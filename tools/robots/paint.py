# What every surface looks like: colour, gloss, metal, where paint has worn, where dirt sits, labels, stitches. Everything is worked out per texel on the detailed surface.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *; import stickers
from bake import fbm,noise3,ss
lin=lambda c:np.where(np.asarray(c,float)<=.04045,np.asarray(c,float)/12.92,((np.asarray(c,float)+.055)/1.055)**2.4)
#        sRGB            rough metal wear(amount, colour, rough, metal)
B=dict(shell=((.90,.90,.89),.46,0,(.8,(.40,.40,.39),.62,0)),shell2=((.90,.90,.89),.52,0,(.7,(.33,.33,.33),.62,0)),frame=((.135,.138,.145),.55,.35,(.75,(.55,.55,.56),.36,.9)),alu=((.72,.72,.73),.34,1,(.35,(.86,.86,.86),.22,1)),steel=((.62,.61,.60),.36,1,(.4,(.80,.79,.77),.24,1)),
 black=((.085,.087,.092),.48,.0,(.45,(.34,.34,.35),.45,.5)),rubber=((.075,.074,.072),.82,0,(.25,(.17,.165,.16),.9,0)),nylon=((.115,.117,.122),.62,0,(.5,(.29,.29,.29),.68,0)),glass=((.010,.012,.018),.05,0,(0,(.1,.1,.1),.3,0)),cable=((.07,.07,.075),.44,0,(.1,(.2,.2,.2),.6,0)),
 accent=((.73,.26,.05),.55,0,(.4,(.70,.45,.30),.7,0)),battery=((.20,.21,.225),.5,0,(.55,(.40,.40,.40),.6,0)),lamp=((.80,.86,.82),.22,0,(0,(.5,.5,.5),.4,0)),vest=((.74,.86,.10),.78,0,(.0,(.7,.8,.3),.8,0)),canvas=((.45,.315,.185),.92,0,(.55,(.64,.52,.36),.95,0)),tape=((.70,.71,.73),.42,.25,(.35,(.42,.42,.42),.7,0)),
 wool=((.86,.36,.06),.97,0,(0,(.8,.5,.2),.97,0)),copper=((.86,.55,.36),.34,1,(.3,(.9,.62,.45),.25,1)),screen=((.02,.025,.03),.16,0,(0,(.1,.1,.1),.3,0)),wood=((.66,.49,.31),.72,0,(.3,(.76,.62,.43),.8,0)),tarp=((.09,.25,.55),.50,0,(.35,(.42,.52,.66),.65,0)),white=((.80,.80,.77),.5,0,(.2,(.62,.61,.57),.6,0)),
 carbon=((.075,.077,.082),.34,0,(.35,(.22,.22,.22),.55,0)),label=((.84,.83,.78),.5,0,(.3,(.6,.59,.55),.7,0)),brown=((.20,.11,.05),.12,0,(0,(.2,.1,.05),.2,0)),glow=((.92,.90,.84),.24,0,(0,(.6,.6,.6),.4,0)),fabric=((.155,.16,.15),.90,0,(.35,(.30,.30,.28),.94,0)),galv=((.63,.65,.66),.46,.9,(.2,(.74,.75,.75),.34,1)),
 foam=((.10,.10,.104),.96,0,(.2,(.2,.2,.2),.97,0)),red=((.62,.055,.04),.40,0,(.3,(.72,.35,.30),.6,0)),button=((.70,.030,.025),.34,0,(.15,(.62,.25,.22),.6,0)),skin=((.6,.4,.3),.6,0,(0,(.6,.4,.3),.6,0)),paper=((.88,.86,.79),.86,0,(.1,(.7,.66,.56),.9,0)))
T=np.zeros((40,10)); 
for k,(c,r,m,(wa,wc,wr,wm)) in B.items(): T[MAT[k]]=[*lin(c),r,m,wa,*(lin(wc)*[1,1,1]),wr]
WM=np.zeros(40); 
for k,x in B.items(): WM[MAT[k]]=x[3][3]
# mud: how high it climbs on each thing (metres), and how thick
MUD=dict(foot_R=(.13,1.),ankle_R=(.13,.8),shin_R=(.40,.62),knee=(.42,.5),thigh_R=(.55,.25),shank=(.36,.9),shankkit=(.30,.9),thigh=(.5,.35),legkit=(.45,.3),wheel=(.62,.85),rocker=(.72,.7),chassis=(.66,.8),deck=(.50,.4),base=(.16,.6),guides=(.25,.3),chair=(.10,.3),desk=(.10,.3),coat=(.95,.45),poncho=(.95,.35),vest=(.95,.15),pouch=(.95,.2))
# stickers and prints laid on by hand: piece -> (from, towards, width, turn in degrees, picture)
D={'biped/chest':[((.10,1.30,1),(0,0,-1),.075,-7,'maple')],'biped/armour':[((-.105,1.33,-1),(0,0,1),.085,0,'plate')],'biped/thigh_R':[((.15,.66,-1),(0,0,1),.055,3,'hazard')],'biped/shin_R':[((1,.33,.03),(-1,0,0),.055,12,'smile')],'biped/hardhat':[((1,1.835,-.03),(-1,-.25,0),.052,-9,'moose')],
 'hound/body':[((1,.74,.12),(-1,0,0),.115,3,'bumper'),((-1,.735,-.05),(1,0,0),.075,0,'caution')],'hound/bow':[((0,2,.40),(0,-1,0),.07,24,'maple')],'hound/thigh':[((1,.60,-.37),(-1,0,0),.042,0,'hazard')],'hound/tarp':[],
 'mule/rocker':[((2,.71,-.32),(-1,0,0),.11,-5,'smile'),((2,.66,.02),(-1,0,0),.10,0,'hazard')],'mule/deck':[((.0,.80,2),(0,0,-1),.17,0,'caution'),((.0,.47,2),(0,0,-1),.30,0,'bumper'),((-.16,.80,2),(0,0,-1),.11,8,'maple')],'mule/turret':[((2,1.10,.41),(-1,0,0),.07,0,'plate')],'mule/crates':[((.12,2,-.2),(0,-1,0),.16,14,'smile'),((-2,.78,-.2),(1,0,0),.15,0,'batt')],
 'hunter/body':[((0,2,.0),(0,-1,0),.045,0,'caution')],'fibre/body':[((.02,.05,2),(0,0,-1),.05,0,'caution')],
 'dock/base':[((.17,.86,2),(0,0,-1),.23,0,'plate'),((-2,1.05,.82),(1,0,0),.22,0,'caution'),((-2,.78,.75),(1,0,0),.14,-9,'maple'),((2,1.30,.86),(-1,0,0),.13,7,'smile'),((-.02,1.17,-2),(0,0,1),.30,0,'bumper')],'rig/desk':[((.44,.30,2),(0,0,-1),.11,8,'moose'),((2,.33,-.8),(-1,0,0),.16,0,'maple')],'rig/chair':[((-.02,.80,2),(0,0,-1),.24,-4,'bumper')]}
LEAF={'biped/foot_R':[((.11,2,-.10),(0,-1,.0),.05,30,'leaf0')],'hound/body':[((-.05,2,.20),(0,-1,0),.062,60,'leaf1'),((.06,2,-.18),(0,-1,0),.055,200,'leaf4')],'hound/tarp':[((.05,2,.12),(0,-1,0),.066,110,'leaf0'),((-.07,2,-.1),(0,-1,0),.06,300,'leaf2')],'mule/deck':[((-.20,2,.35),(0,-1,0),.07,20,'leaf0'),((.22,2,-.5),(0,-1,0),.065,140,'leaf1'),((-.05,2,.22),(0,-1,0),.06,250,'leaf4')],'mule/crates':[((-.12,2,-.31),(0,-1,0),.07,80,'leaf1')],'mule/rocker':[((.6,2,.33),(0,-1,0),.066,10,'leaf0'),((.55,2,-.2),(0,-1,0),.06,190,'leaf2')],'dock/base':[((-.3,2,.68),(0,-1,0),.085,40,'leaf0'),((.2,2,.62),(0,-1,0),.08,170,'leaf1'),((-.42,2,-.3),(0,-1,0),.085,70,'leaf4'),((.36,2,.2),(0,-1,0),.08,260,'leaf0'),((.1,2,-.7),(0,-1,0),.08,10,'leaf2')]}
def stamp(st,img,c,N,up,w,depth=.03,rim=True,wear=.35):
    """lay a picture on the surface: plane at c facing N"""
    p,n=st['p'],st['n']; N=np.asarray(N,float); N=N/np.linalg.norm(N); x=np.cross(up,N); x/=np.linalg.norm(x); y=np.cross(N,x); I=stickers.img(img) if isinstance(img,str) else img; h=w*I.shape[0]/I.shape[1]; q=p-c; a=(q@x)/w+.5; b=.5-(q@y)/h; ok=(a>0)&(a<1)&(b>0)&(b<1)&(np.abs(q@N)<depth)&(n@N>.35); i=np.flatnonzero(ok)
    if not len(i): return 0
    from scipy.ndimage import map_coordinates,uniform_filter
    k=max(1,int(I.shape[1]/w*.0016)); I=uniform_filter(I,(k,k,0)) if k>1 else I; s=np.stack([map_coordinates(I[...,z],[b[i]*I.shape[0]-.5,a[i]*I.shape[1]-.5],order=1,mode='nearest') for z in range(4)],1); al=s[:,3]*(1-wear*ss(.60,.74,fbm(p[i],60,3,9)))
    st['rgb'][i]=st['rgb'][i]*(1-al[:,None])+s[:,:3]/np.maximum(s[:,3:],.05).clip(0,1)*al[:,None]; st['a'][i]*=1-al; st['rough'][i]=st['rough'][i]*(1-al)+.42*al; st['metal'][i]*=1-al; return len(i)
def cast(st,o,d):
    if 'R' not in st: st['R']=Rays(st['v'],st['f'])
    d=np.asarray(d,float); d=d/np.linalg.norm(d); t,D,_,_=st['R'].hit(np.array([o],float),d[None]); return None if t[0]<0 else np.asarray(o)+d*D[0]
def plates(st,mat,names,seed=0):
    """fit a picture on every flat solid of one material"""
    v,f,m=st['v'],st['f'],st['mt']; k=m==MAT[mat]
    if not k.any(): return
    c=components(v,f[k]); F=f[k]
    for i in range(c.max()+1):
        q=F[c==i]; n,a=fnormal(v,q); w=np.abs(np.round(n,2)); u,iv=np.unique(np.round(n,1),axis=0,return_inverse=True); s=np.bincount(iv.reshape(-1),a); N=(n[iv.reshape(-1)==s.argmax()]).mean(0); N/=np.linalg.norm(N); V=v[np.unique(q)]; C=(V.max(0)+V.min(0))/2
        out=C-st['mid']; N=N if N@out>=0 or abs(N[1])>.8 else -N
        if N[1]<-.8: N=-N
        e=[(np.array([0,1.,0]) if abs(N[1])<.75 else np.array([0,0,-1.]))]; up=e[0]-N*(e[0]@N); up/=np.linalg.norm(up); x=np.cross(up,N)
        if abs(N[1])>.75:   # lying flat: follow the longer side
            P=(V-C)-((V-C)@N)[:,None]*N; _,_,vt=np.linalg.svd(P,full_matrices=False); x=vt[0]*(1 if vt[0][0]>=0 else -1); up=np.cross(N,x)
        W_=np.ptp(V@x); H_=np.ptp(V@up); nm=names[(i+seed)%len(names)]; I=stickers.img(nm); asp=I.shape[1]/I.shape[0]
        if W_/H_<asp*.98: # crop to the plate
            wd=int(I.shape[0]*W_/H_); o=(I.shape[1]-wd)//2; I=I[:,o:o+max(8,wd)] if W_/H_>.8 or nm.startswith('screen') else np.rot90(I)
        elif W_/H_>asp*1.02: ht=int(I.shape[1]*H_/W_); I=I[:max(8,ht)]
        stamp(st,I,C+N*0,N,up,W_*1.0,depth=max(.012,np.abs((V-C)@N).max()+.002),wear=.0 if nm.startswith('screen') else .3)
def bump(st,h,ax,ay,k):
    """tilt normals by the slope of a height map given along two surface directions"""
def paint(c):
    p=c['p']; n=c['n'].copy(); m=c['m']; w=p@c['place'][:3,:3].T+c['place'][:3,3]; m=np.where(np.hypot(p[:,1],p[:,2])<.150+.004*np.abs(p[:,0])/.1,MAT['shell2'],m) if c['name']=='mule/wheel' and True else m; c['m']=m; t=T[m]; nm=c['name']; short=nm.split('/')[1]; fam=nm.split('/')[0]; c['mt']=c['mv']; c['mid']=(c['v'].max(0)+c['v'].min(0))/2
    A=fbm(w,16,4,1); Bn=fbm(w,75,3,2); C=fbm(w,330,2,3); st=dict(c); st.update(rgb=t[:,:3].copy(),rough=t[:,3].copy(),metal=t[:,4].copy(),a=np.where(m==MAT['shell'],1.,np.where(m==MAT['shell2'],.5,0.)))
    is_=lambda *k:np.isin(m,[MAT[x] for x in k]); metalbody=fam in('mule','dock')
    st['rgb']*=(1+.22*(A-.5)+.16*(Bn-.5))[:,None]; st['rough']=np.clip(st['rough']+.20*(Bn-.5)+.10*(C-.5),.03,1)
    if 'cloth' in c and c['cloth']: cloth(st,c,A,Bn,C)
    # wood grain
    k=is_('wood')
    if k.any(): g=noise3(w[k]*[1,1,1] if np.ptp(w[k][:,0])<np.ptp(w[k][:,2]) else w[k][:,[2,1,0]],np.array([260,260,9.]),5)*.6+noise3(w[k],np.array([40,60,60.]),6)*.4; st['rgb'][k]*=(.62+.62*g)[:,None]
    k=is_('wool')
    if k.any(): r=np.sin(np.arctan2(w[k][:,2]+.03,w[k][:,0])*46 if short=='beanie' else w[k][:,0]*620); st['rgb'][k]*=(.86+.20*r+.2*(C[k]-.5))[:,None]
    k=is_('fabric','canvas') if not c.get('cloth') else np.zeros(len(m),bool)
    if k.any(): st['rgb'][k]*=(1+.5*(C[k]-.5))[:,None]
    k=is_('carbon')
    if k.any(): q=np.floor((w[k][:,0]+w[k][:,2])/.0035)+np.floor((w[k][:,0]-w[k][:,2])/.0035); st['rgb'][k]*=(1+.35*(q%2*2-1))[:,None]; st['rough'][k]+=.05*(q%2*2-1)
    k=is_('galv')
    if k.any(): st['rgb'][k]*=(.72+.55*noise3(w[k]+.03*Bn[k][:,None],62,8))[:,None]; st['rough'][k]+=.14*(noise3(w[k],62,8)-.5)
    # worn edges: paint gone where the body curves outward, more on corners that touch the world
    if not c.get('cloth'):
        cv=c['conv']; e=np.maximum(ss(.17,.42,cv+((Bn-.55)*.62+(A-.5)*.35+(C-.5)*.2)*ss(.01,.12,cv)),ss(.80,.84,fbm(w,48,2,61))*ss(.55,.7,A)*.9)*t[:,5]; e*=~is_('lamp','glass','glow','screen','brown'); wc=t[:,6:9].copy(); wr=t[:,9].copy(); wm=WM[m].copy()
        if metalbody: k=is_('shell','shell2'); wc[k]=lin((.50,.49,.47)); wr[k]=.45; wm[k]=.8; rst=k&(Bn>.55); wc[rst]=lin((.36,.20,.11)); wr[rst]=.85; wm[rst]=.1
        # scuffs in the middle of panels: long, thin, few
        k=is_('shell','shell2','frame','battery','nylon'); q=w@axis([.3,1,.2],.6).T; sc=np.zeros(len(m)); sc[k]=ss(.80,.86,noise3(q[k],np.array([22,420,38.]),11))*ss(.52,.66,noise3(q[k],14,12))*.55; sc2=np.zeros(len(m)); q=w@axis([1,.2,.5],1.9).T; sc2[k]=ss(.82,.87,noise3(q[k],np.array([26,460,30.]),13))*ss(.55,.68,noise3(q[k],11,14))*.55; e=np.maximum(e,np.maximum(sc,sc2)*t[:,5])
        mix(st,wc,wr,wm,e)
    plates(st,'label',['hazard'] if len(c['places'])>1 and nm!='mule/wheel' and fam in('hound','mule','biped') and any(np.linalg.det(P_[1][:3,:3])<0 for P_ in c['places']) else {'biped':['plate','batt','caution'],'hound':['plate','caution','batt'],'mule':['caution','plate','batt'],'dock':['batt'],'rig':['caution','batt'],'hunter':['plate','batt'],'fibre':['caution','plate','batt']}[fam]); plates(st,'screen',['screen0','screen1','screen2']); plates(st,'paper',['note'])
    for o,d,wd,ang,im in D.get(nm,[])+LEAF.get(nm,[]):
        q=cast(st,o,d)
        if q is None: print('   sticker misses',nm,im); continue
        d=-np.asarray(d,float); d/=np.linalg.norm(d); up=np.array([0,1.,0]) if abs(d[1])<.7 else np.array([0,0,-1.]); up=up-d*(up@d); up/=np.linalg.norm(up); up=axis(d,np.radians(ang))@up; r=stamp(st,im,q,d,up,wd,depth=.018 if wd<.1 else .03,wear=.12 if im.startswith('leaf') else .35)
        if not r: print('   sticker empty',nm,im)
    # dirt: grime in the creases, streaks below edges on standing walls, mud from the ground up
    cre=1-c['near']; g=ss(.30,.85,cre+(A-.5)*.5)*.62*(~is_('screen','glow')); dust=lin((.27,.235,.19)); mix(st,np.broadcast_to(dust*.55,(len(m),3)),.86,0,g)
    up=ss(.55,.95,n[:,1])*ss(.42,.72,A+(.5-c['far'])*.2)*.30*(1-is_('glass','screen','lamp','paper','label')*.8); mix(st,np.broadcast_to(dust,(len(m),3)),.9,0,up)
    if fam in('mule','dock','hound'): k=is_('shell','shell2','galv'); s=noise3(w,np.array([95,5.,95]),21)*ss(.6,.2,np.abs(n[:,1])); st['rgb']*=(1-.30*ss(.55,.85,s)*k)[:,None]
    if short in MUD and not(fam=='rig' and short=='headset'):
        h,a=MUD[short]; x=ss(h,h*.25,w[:,1]); d=x*1.15+(fbm(w,38,4,31)-.5)*1.5+cre*.35-.12; big=ss(.50,.66,d)*a; wet=noise3(w,9,33); mud=lin((.30,.225,.155))*(.62+.5*Bn[:,None])*(1-.35*wet[:,None]); spl=np.maximum(ss(.86,.90,noise3(w,170,35)+x*.10-.04),ss(.90,.93,noise3(w,80,36)+x*.08-.03))*ss(1.7*h,h*.8,w[:,1])*a*.8; mix(st,mud,np.clip(.93-.40*ss(.5,.8,wet),.3,1),0,np.maximum(big,spl)*(1-.55*is_('lamp','glass')))
        c['mudh']=big
        # mud has thickness
        gx=np.stack([fbm(w+np.eye(3)[i]*.0016,110,2,37)-fbm(w-np.eye(3)[i]*.0016,110,2,37) for i in range(3)],1)*1.1; gx-=n*(gx*n).sum(1)[:,None]; n-=gx*big[:,None]; n/=np.linalg.norm(n,axis=1)[:,None]
    st['rgb']=np.clip(st['rgb'],.0015,1); return dict(rgb=st['rgb'],a=st['a'],rough=np.clip(st['rough'],.03,1),metal=np.clip(st['metal'],0,1),n=st.get('nn',n) if c.get('cloth') else n)
def mix(st,col,ro,me,k): st['rgb']+=(col-st['rgb'])*k[:,None]; st['rough']+=(ro-st['rough'])*k; st['metal']+=(me-st['metal'])*k; st['a']*=1-k
def cloth(st,c,A,Bn,C):
    """seams, hems, pockets, stitches from the flat pattern; height gives the thread its shadow"""
    q=c['attr']; x,y,e=q[:,0],q[:,1],q[:,2]; ay=np.abs(y); kind=c['cloth']; front=y>0; n=st['n']; f=c['f'][c['tri']]; P,Qa=c['v'],c['attrv']
    def seam(d,w=.0035): return ss(w,0,np.abs(d))
    def stitch(d,s,off=.006): return ss(.0011,.0004,np.abs(np.abs(d)-off))*ss(.35,.55,np.abs((s/.0042)%1-.5)*2)
    H=lambda x,y,e:0.
    if kind=='vest':
        zip_=lambda x,y:np.where(y>.03,np.abs(x),9.); pock=lambda x,y:np.where((y>.19)&(y<.345),np.maximum(np.abs(np.abs(x)-.195)-.035,np.abs(y-.28)-.055),9.)
        H=lambda x,y,e:.0016*ss(.0,.012,np.where(e<.014,.012-e,0))+.0022*ss(.008,.003,zip_(x,y))*(.7+.3*np.sign(np.sin(y*1400)))+.0012*ss(.002,-.002,pock(x,y))+.0008*(ss(.0,.0015,.025-np.abs(np.abs(y)-.412))+ss(.0,.0015,.021-np.abs(np.abs(x)-.127))*(np.abs(y)<.395))
        z=zip_(x,y); mix(st,np.broadcast_to(lin((.09,.09,.09)),(len(x),3)),.5,.2,ss(.009,.007,z)); mix(st,np.broadcast_to(lin((.86,.40,.07)),(len(x),3)),.8,0,ss(.013,.011,e)*.95); ho=(c['m']==MAT['vest'])
        msh=(np.sin(x*2100)*np.sin(y*2100)); st['rgb'][ho]*=(1+.13*msh[ho])[:,None]; tp=c['m']==MAT['tape']; st['rgb'][tp]*=(1-.12*(np.sin(x[tp]*1500+y[tp]*900)*np.sin(x[tp]*1500-y[tp]*900)>.4)-.35*ss(.56,.7,A[tp]))[:,None]; st['rgb'][ho]*=(1-.35*ss(.5,.75,A[ho]))[:,None]
    elif kind=='coat':
        P1=lambda x,y:np.where(y>0,np.maximum(np.abs(np.abs(x)-.115)-.066,np.abs(y-.50)-.072),9.); P2=lambda x,y:np.where(y>0,np.maximum(np.abs(x+.10)-.050,np.abs(y-.235)-.055),9.); pl=lambda x,y:np.where(y>.05,np.abs(x-.022),9.)
        H=lambda x,y,e:.0018*ss(0,.014,np.where(e<.018,.014-e,0))+.0020*ss(.0025,-.0025,P1(x,y))+.0018*ss(.0025,-.0025,P2(x,y))+.0016*ss(.0015,-.0015,x-.022)*(y>.05)+.0012*ss(.0025,-.0025,np.abs(np.abs(x)-.205)-.004)+.0010*np.where(y<0,ss(.002,-.002,np.abs(y+.13)-.005),0)
        s=np.zeros(len(x))
        for d,along in((P1(x,y)+.006,x+y),(P2(x,y)+.006,x+y),(np.where(y>.05,x-.022+.007,9.),y),(np.abs(np.abs(x)-.205)-.009,y),(np.where(y<0,np.abs(y+.13)-.010,9.),x),(e-.016,x+y)): s=np.maximum(s,ss(.0012,.0005,np.abs(d))*(np.abs((along/.0045)%1-.5)<.33))
        mix(st,np.broadcast_to(lin((.70,.56,.36)),(len(x),3)),.9,0,s*.75); tw=np.sin((x+y)*2300); st['rgb']*=(1+.07*tw+.35*(C-.5))[:,None]
        ed=np.minimum(np.abs(P1(x,y)),np.minimum(np.abs(P2(x,y)),np.minimum(e,np.where(y>.05,np.abs(x-.022),9.)))); mix(st,np.broadcast_to(lin((.66,.55,.40)),(len(x),3)),.95,0,ss(.006,.0,ed+(Bn-.5)*.008)*.55); mix(st,np.broadcast_to(lin((.62,.51,.36)),(len(x),3)),.95,0,ss(.52,.72,A)*.40)
        # oil and a sewn-on patch at the back
        oil=ss(.62,.72,fbm(c['p'],9,3,44))*.6; mix(st,np.broadcast_to(lin((.16,.12,.085)),(len(x),3)),.7,0,oil); pt=np.maximum(np.abs(x-.09)-.055,np.abs(y+.42)-.045); k=ss(.001,-.001,pt+.004*(Bn-.5)); mix(st,np.broadcast_to(lin((.44,.12,.08)),(len(x),3))*(1+.5*((np.floor(x/.012)+np.floor(y/.012))%2)[:,None]),.93,0,k); mix(st,np.broadcast_to(lin((.9,.88,.8)),(len(x),3)),.9,0,ss(.004,.002,np.abs(pt+.004))*(np.abs(((x+y)/.011)%1-.5)<.17))
        for bx,by in((.036,.10),(.036,.22),(.036,.34),(.036,.46),(.036,.58)): r=np.hypot(x-bx+.014,y-by); mix(st,np.broadcast_to(lin((.52,.40,.24)),(len(x),3)),.35,.9,ss(.0085,.0075,r)); st['rgb']*=(1-.5*ss(.0012,.0,np.abs(r-.0088)))[:,None]
    else:
        H=lambda x,y,e:.0012*ss(0,.015,np.where(e<.02,.015-e,0))+.0008*np.abs(np.sin(x*np.pi/.0085))*np.abs(np.sin(y*np.pi/.0085))+.0016*ss(.012,.0,np.minimum(np.abs((x+.09)%.36-.18),np.abs((y+.1)%.30-.15)))
        wv=(np.floor(x/.0085)+np.floor(y/.0085))%2; st['rgb']*=(1+.10*(wv*2-1))[:,None]; cr=np.minimum(np.abs((x+.09)%.36-.18),np.abs((y+.1)%.30-.15)); mix(st,np.broadcast_to(lin((.42,.54,.72)),(len(x),3)),.62,0,ss(.007,.0,cr+(Bn-.5)*.008)*.55); mix(st,np.broadcast_to(lin((.36,.48,.66)),(len(x),3)),.7,0,ss(.60,.72,fbm(c['p'],22,4,51))*.4)
        g=np.where(e<.05,np.hypot((x+.02)%.17-.085,e-.022),9.); mix(st,np.broadcast_to(lin((.80,.70,.42)),(len(x),3)),.35,.95,ss(.0105,.0095,g)); st['rgb']*=(1-.85*ss(.0062,.0052,g))[:,None]; tp=np.maximum(np.abs(x-.16)-.10,np.abs(y-.30)-.024); mix(st,np.broadcast_to(lin((.64,.65,.67)),(len(x),3))*(1+.2*(C-.5)[:,None]),.34,.35,ss(.0005,-.0005,tp+.003*(Bn-.5)))
    # height to normal: pattern directions on the bent surface
    d=.0011; hx=(H(x+d,y,e)-H(x-d,y,e))/(2*d); hy=(H(x,y+d,e)-H(x,y-d,e))/(2*d); he=(H(x,y,e+d)-H(x,y,np.maximum(e-d,0)))/(2*d)
    Pa,Pb,Pc=P[f[:,0]],P[f[:,1]],P[f[:,2]]; qa,qb,qc=Qa[f[:,0]],Qa[f[:,1]],Qa[f[:,2]]; e1,e2=Pb-Pa,Pc-Pa; g=np.cross(e1,e2); g2=np.maximum((g*g).sum(1),1e-20)[:,None]; c1=np.cross(e2,g)/g2; c2=np.cross(g,e1)/g2; G=[c1*(qb-qa)[:,i:i+1]+c2*(qc-qa)[:,i:i+1] for i in range(3)]; gr=G[0]*hx[:,None]+G[1]*hy[:,None]+G[2]*he[:,None]; L=np.linalg.norm(gr,axis=1)[:,None]; gr*=np.minimum(1,1.1/np.maximum(L,1e-9)); nn=n-gr; st['nn']=nn/np.linalg.norm(nn,axis=1)[:,None]
