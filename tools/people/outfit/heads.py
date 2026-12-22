# heads.py <beanie|boonie|headset|helmet|rig>
import sys; sys.path.insert(0,sys.path[0]); from gear import *; from PIL import ImageDraw
from scipy.ndimage import map_coordinates, gaussian_filter1d
name=sys.argv[1]; g=Gear('head-'+name,(1024,1024)); B=g.B; V,F,M,UV=B['v'].copy(),B['f'],B['mat'],B['uv']; k1=np.where(M==1)[0]; isl=islands(B,1); IS=np.full(len(F),-1); IS[k1]=isl[k1] if len(isl)==len(F) else isl; head=np.where(IS==1)[0]; Fh=F[head]
uvh=UV[head].copy(); ev=V[F[np.isin(IS,(10,11))]].reshape(-1,3).mean(0); ne=np.linalg.norm(V[Fh].mean(1)-[ev[0]+.03,ev[1]+.01,ev[2]],axis=1).argmin()
if uvh[ne].mean(0)[1]>.5: uvh[...,1]=1-uvh[...,1]
cap=[(0,333),(60,338),(130,335),(180,328),(240,302),(258,285),(285,240),(325,200),(380,175),(450,160),(520,175),(575,200),(615,240),(640,285),(660,302),(720,328),(770,337),(840,338),(900,333),(900,-40),(0,-40)]
im=Image.new('L',(900,900),0); ImageDraw.Draw(im).polygon(cap,fill=255); cm=np.asarray(im)/255.; fc=map_coordinates(cm,[np.clip(uvh[...,1]*900,0,899),np.clip(uvh[...,0]*900,0,899)],order=1); inside=fc.mean(1)>.5; HW=lambda n:onebone(n,Head=1.)
c0=np.array([0,.018,1.71]); capv=np.unique(Fh[inside]); P0=V[capv]; print('cap',len(capv),P0.min(0).round(3),P0.max(0).round(3))
# radius of the head (with a thin cap on it) in every direction: smooth map over angle and height
from scipy.spatial import cKDTree as KT
tree=KT(np.c_[(P0-c0)/np.linalg.norm(P0-c0,axis=1,keepdims=True)]); R0=np.linalg.norm(P0-c0,axis=1)
def skull(d): dd,i=tree.query(d,k=14); w=1/(dd+.03)**2; return (R0[i]*w).sum(-1)/w.sum(-1)
def dome(z0,z1,n=22,m=64,off=.0,flat=0.,top=1.,tilt=None,sq=1.):
    """rings from the edge at height z0 (function of angle) to the crown, `off` metres outside the head"""
    an=np.arange(m)/m*2*np.pi; R=[]; zb=z0(an) if callable(z0) else np.full(m,z0); 
    for t in np.linspace(0,1,n): 
        el0=np.arctan2(zb-c0[2],.10); el=el0+(np.pi/2*.985-el0)*t; d=np.stack([np.sin(an)*np.cos(el),np.cos(an)*np.cos(el),np.sin(el)],1); r=skull(d)+(off(an,t) if callable(off) else off); q=c0+d*r[:,None]; R.append(q)
    R=np.array(R)
    for _ in range(3): R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4; R=(np.roll(R,1,1)+2*R+np.roll(R,-1,1))/4
    q=R-R[-1].mean(0)*[1,1,0]; rho=np.hypot(q[...,0],q[...,1]).mean(1); j=int(np.argmin(np.abs(rho-.050))); zc=R[j,:,2]+rho[j]**2/(2*.19)  # a round crown, not a point
    for i in range(j+1,n): k=rho[i]/rho[j]; R[i,:,2]=(zc*k+zc.mean()*(1-k))-rho[i]**2/(2*.19)
    return an,R
def skin_of(R,edge_in=.004,th=.0022,cap_=True):
    """rings (edge first) -> a sheet with thickness, turned in at the edge"""
    n=[]; e=R[0]; c=e.mean(0); inn=(c-e); inn/=np.linalg.norm(inn,axis=1,keepdims=True); up=R[1]-R[0]; up/=np.linalg.norm(up,axis=1,keepdims=True); pre=[e+inn*th+up*.012,e+inn*th+up*.002,e+inn*th*.6-up*.0008,e-up*.0006*0]; return np.concatenate([np.array(pre),R[0:]]) if edge_in else R
def shut(R): v,f,u=rings(R,False,True); return v,f,u
tail=lambda v,f: f[:,::-1] if np.einsum('ij,ij->i',v[f[:,0]]-v.mean(0),np.cross(v[f[:,1]]-v.mean(0),v[f[:,2]]-v.mean(0))).sum()<0 else f
def add(kind,part,**k): v,f,u=part[:3]; f2=tail(v,f); u=u if f2 is f else u[:,::-1]; g.add(kind,(v,f2,u,part[3] if len(part)>3 and part[3] is not None else HW(len(v))),**k)
if name=='beanie':
    front=lambda an:1.742-.052*(1-np.cos(an))/2-.010*np.sin(an)**2; an,R=dome(front,None,26,72,off=lambda a,t:.0015+.004*np.exp(-((t-.45)/.3)**2)*(1-np.cos(a))/2); R=R+0; 
    slouch=np.linspace(0,1,26)[:,None]; nn=noise(R*14,1,3,4); d=R-c0; d/=np.linalg.norm(d,axis=-1,keepdims=True); R=R+d*(nn*.004*np.clip(slouch*2,0,1))[...,None]+np.array([0,-.012,-.004])*np.clip((slouch-.55)/.45,0,1)[...,None]**1.5
    draw=lambda l,c:c.values() and (c['col']*S(74,72,66)/S(78,84,68)*.95,c['h'],c['r'],c['th'],c['sh'])
    add('knit',shut(skin_of(R)),uvrot=False,keep=1.)
    # turned-up band, 5.5 cm, thick and a little uneven
    band=[]; hts=[(.0045,.004),(.0075,.0),(.0095,.004),(.0100,.016),(.0098,.030),(.0092,.043),(.0072,.052),(.0045,.0545),(.0025,.050),(.0020,.030),(.0025,.006)]; 
    up=R[8]-R[0]; up/=np.linalg.norm(up,axis=1,keepdims=True); ou=R[3]-c0; ou-=up*(ou*up).sum(1,keepdims=True); ou/=np.linalg.norm(ou,axis=1,keepdims=True); ln=np.linalg.norm(np.diff(R,axis=0),axis=2); s_=np.r_[np.zeros((1,72)),np.cumsum(ln,0)]; wob=.0016*noise(np.c_[np.sin(an)*2,np.cos(an)*2,0*an],1,2,8)
    for o_,h_ in hts: base=np.stack([[np.interp(h_,s_[:,j],R[:,j,k]) for k in range(3)] for j in range(72)]); band.append(base+ou*(o_+wob*(h_>.03)+.0006)[:,None] if np.ndim(wob) else base+ou*o_)
    v,f,u=rings(np.array(band),True,False); add('knit',(v,f,u),keep=1.1,seed=1)
    g.finish(5500,dirt=.35,aod=.05)
if name in('boonie','headset'):
    m=72; an=np.arange(m)/m*2*np.pi; hz=1.744; bz=hz-.010*(1-np.cos(an)); 
    def baseR(dz,off): el=np.arctan2(bz+dz-c0[2],.10); d=np.stack([np.sin(an)*np.cos(el),np.cos(an)*np.cos(el),np.sin(el)],1); r=skull(d); return c0+d*r[:,None]+np.stack([np.sin(an),np.cos(an),0*an],1)*off
    B0=baseR(0,.007); B0[:,2]=bz; ce=np.array([0,B0[:,1].mean(),0]); 
if name=='boonie':
    prof=[(1.0,0),(1.0,.012),(.985,.028),(.965,.045),(.935,.062),(.89,.074),(.82,.081),(.70,.085),(.45,.087),(.2,.088),(.03,.088)]; R=[]; ps=curve(np.c_[np.array(prof),np.zeros(len(prof))],22)[:,:2]
    for q,h_ in ps: r=np.stack([(B0[:,0]-ce[0])*q+ce[0],(B0[:,1]-ce[1])*q+ce[1],B0[:,2]*0+hz-.004+h_-.010*(1-np.cos(an))*(1-h_/.09)],1); r+=(np.stack([np.sin(an),np.cos(an),0*an],1)*(.0025*noise(r*30,1,3,2))[:,None])*(q>.3); r[:,2]+=.0035*noise(r*22,1,3,5)*(h_>.05); R.append(r)
    R=np.array(R); print('crown over skull',(np.linalg.norm(R[8]-c0,axis=1)-skull((R[8]-c0)/np.linalg.norm(R[8]-c0,axis=1,keepdims=True))).min()); add('canvas',shut(skin_of(R)),tint=(.80,.84,.70),keep=1.,draw=lambda l,c:(c['col'],c['h'],c['r'],np.maximum(c['th'],stitch(np.abs(l[...,2]-(hz+.066)),l[...,0]+l[...,1],2*mm,3*mm,2.1*mm,.3*mm)[0]),c['sh']))
    o_=np.stack([np.sin(an),np.cos(an),0*an],1); br=[]; w_=.058; droop=lambda t,a:-.007*t-.012*t**2*(1+.5*np.sin(a)**2)+.006*t*noise(np.c_[np.sin(a)*1.6,np.cos(a)*1.6,0*a+3],1,2,6)+.010*t**2*np.exp(-((np.abs(np.sin(a))-1)/.35)**2)
    e0=B0.copy(); 
    for t in np.linspace(0,1,9): q=e0+o_*(w_*t+.0005); q[:,2]+=droop(t,an)+.0012*(1-t*.2); br.append(q)
    q=e0+o_*(w_+.0012); q[:,2]+=droop(1,an); br.append(q)
    for t in np.linspace(1,0,9): q=e0+o_*(w_*t-.0005); q[:,2]+=droop(t,an)-.0012; br.append(q)
    v,f,u=rings(np.array(br),True,False); add('canvas',(v,f,u),tint=(.80,.84,.70),keep=1.,draw=lambda l,c:(c['col'],c['h']+(-.25*mm*np.exp(-((((np.hypot(l[...,0],l[...,1]-ce[1])-.10)/.0065)%1-.5)*.0065/(.7*mm))**2)),c['r'],np.maximum(c['th'],.6*(np.abs((((np.hypot(l[...,0],l[...,1]-ce[1])-.10)/.0065)%1-.5)*.0065)<.35*mm)),c['sh']))
    q=B0+o_*.0016; q[:,2]+=.012; v,f,u,_=strap(q,o_,.019,1.4*mm,closed=True,resample=False); add('webbing',(v,f,u),tint=(.8,.85,.7),keep=.6)
    for a in np.linspace(0,2*np.pi,9)[:-1]+.2: i=int(a/(2*np.pi)*m)%m; q=np.array([B0[i]+o_[i]*(.002+.0035*np.sin(np.pi*t))+[0,0,.001+.022*t] for t in np.linspace(0,1,6)]); v,f,u,_=strap(q,np.repeat(o_[i][None],6,0),.012,1*mm); add('webbing',(v,f,u),tint=(.75,.8,.65),keep=.4)
    g.finish(5200,dirt=.45,aod=.06)
if name=='headset':
    prof=[(1.0,-.004),(1.0,.010),(.99,.026),(.955,.044),(.89,.060),(.78,.072),(.62,.080),(.42,.085),(.2,.0875),(.03,.088)]; ps=curve(np.c_[np.array(prof),np.zeros(len(prof))],22)[:,:2]; R=[]
    for q,h_ in ps: R.append(np.stack([(B0[:,0])*q,(B0[:,1]-ce[1])*q+ce[1]-.004*(h_/.09),0*an+hz+h_-.012*(1-np.cos(an))*(1-h_/.09)],1))
    R=np.array(R); T3=(.62,.62,.54); seams=lambda l,c:(c['col'],c['h']+.35*mm*np.exp(-(np.abs(np.sin(np.arctan2(l[...,0],l[...,1]-ce[1])*3))*np.hypot(l[...,0],l[...,1]-ce[1])/3/(1.6*mm))**2),c['r'],np.maximum(c['th'],stitch(np.abs(np.sin(np.arctan2(l[...,0],l[...,1]-ce[1])*3))*np.hypot(l[...,0],l[...,1]-ce[1])/3,l[...,2],2.2*mm,3*mm,2.1*mm,.28*mm)[0]),c['sh']); add('canvas',shut(skin_of(R)),tint=T3,draw=seams,keep=1.)
    a=np.linspace(-1.02,1.02,25); R=[]; 
    for t in np.linspace(0,1,8): R.append(np.stack([np.interp(a%(2*np.pi),np.r_[an,2*np.pi],np.r_[B0[:,0],B0[:1,0]])*(1-.10*t*0),np.interp(a%(2*np.pi),np.r_[an,2*np.pi],np.r_[B0[:,1],B0[:1,1]])+t*.072*np.cos(a*.78)**.7,0*a+hz-.002-.013*t-.030*np.sin(a)**2*(.35+.65*t)],1))
    R=np.array(R); top=R+[0,0,.0016]; bot=R-[0,0,.0016]; full_=np.array([np.r_[top[i],bot[i][::-1]] for i in range(8)]+[np.r_[R[7],R[7][::-1]]+(R[7]-R[6]).mean(0)*.12]); v,f,u=rings(full_,False,False); add('canvas',(v,f,u),tint=T3,keep=.9,draw=lambda l,c:(c['col'],c['h'],c['r'],np.maximum(c['th'],.6*(np.abs((((l[...,1]+.022*(np.abs(l[...,0])/.07)**2)/.0085)%1-.5)*.0085)<.35*mm)),c['sh']))
    v,f,u=lathe([(.0002,.0040),(.004,.0036),(.0062,.0015),(.0064,-.001)],14); add('canvas',(v+[0,ce[1]-.004,hz+.088],f,u),tint=T3,keep=.4)
    ear=np.array([.083,-.004,1.668])
    for s in(-1,1):
        cup=lathe([(.0002,.034),(.018,.0335),(.028,.030),(.0325,.022),(.0335,.012),(.031,.009),(.034,.007),(.0365,.0),(.034,-.008),(.024,-.011)],26); v=cup[0]*[1.,1.18,1.]; M_=basis(ear*[s,1,1]+[s*.010,0,0],(s,0,.06)); add('plastic',(place(M_,v),cup[1],cup[2]),tint=(1.0,1.02,.92),keep=.9); v,f,u=rbox((.030,.034,.006),.003,2); add('rubber',(place(M_,v+[0,0,.035]),f,u),keep=.4,tint=.8)
    b_=[]; 
    for t in np.linspace(-1,1,33): a_=t*np.pi*.5; q=np.array([np.sin(a_),0,np.cos(a_)]); r=skull(q/np.linalg.norm(q))+.020; b_.append([np.sin(a_)*max(.112,r),-.006+.004*np.cos(a_),1.690+np.cos(a_)*(c0[2]+r-1.690)])
    b_=np.array(b_); nr=b_-np.array([0,0,1.70]); v,f,u,_=strap(b_,nr,.022,5*mm,edge=5); add('leather',(v,f,u),tint=(.5,.55,.6),keep=.8)
    q=curve(np.array([ear*[-1,1,1]+[-.030,.018,-.020],ear*[-1,1,1]+[-.028,.050,-.045],[-.080,.085,1.600],[-.045,.128,1.588]]),18); v,f,u,_=tube(q,.0026,8); add('rubber',(v,f,u),keep=.6); v,f,u=rbox((.026,.012,.014),.005,3); add('rubber',(place(basis(q[-1]+[.006,0,0],(.3,1,0)),yz(v)),f[:,::-1],u[:,::-1]),keep=.5); q=curve(np.array([ear+[.022,-.01,-.030],ear+[.018,-.03,-.075],[.075,-.055,1.545],[.060,-.085,1.47]]),20); v,f,u,_=tube(q,.0024,7,w=onebone(20,Head=.5,Neck=.5)); add('rubber',(v,f,u,_),keep=.5)
    v,f,u=lathe([(.0002,.0016),(.0014,.0014),(.0018,0)],8); add('led',(place(basis(ear*[1,1,1]+[.049,.012,-.02],(1,0,0)),v),f,u),keep=.3); g.finish(6200,dirt=.3,aod=.06)
if name=='helmet':
    m=80; ed=lambda an:1.742-.048*np.exp(-((np.abs(((an+np.pi)%(2*np.pi))-np.pi)-1.55)/.42)**2)*0-.012*np.clip(1-np.cos(an),0,1)-.034*smoothstep(1.95,2.5,np.abs(((an+np.pi)%(2*np.pi))-np.pi))+.012*np.exp(-((np.abs(((an+np.pi)%(2*np.pi))-np.pi)-1.5)/.35)**2)
    an,R=dome(ed,None,26,m,off=lambda a,t:.019+.004*(1-t)); sc=np.array([1.02,1.03,1.0]); R=(R-c0)*sc+c0; 
    for _ in range(6): R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4; R[1:]=(np.roll(R[1:],1,1)+2*R[1:]+np.roll(R[1:],-1,1))/4
    HT=(1.55,1.65,1.32)
    def draw(l,c): # vents, and strips of hook and loop
        x,y,z=l[...,0],l[...,1]-c0[1],l[...,2]-c0[2]; col,h,r=c['col'],c['h'],c['r']; vt=np.zeros(x.shape); 
        for sx in(-1,1):
            for (ay,az,ro) in((.045,.075,.5),(-.030,.092,.0),(-.085,.055,-.6)): dy,dz=(y-ay)*np.cos(ro)+(z-az)*np.sin(ro),-(y-ay)*np.sin(ro)+(z-az)*np.cos(ro); vt=np.maximum(vt,(x*sx>.03)*smoothstep(1.1,.9,((np.abs(dy)/.022)**4+(np.abs(dz)/.0065)**4)**.25))
        h=h-3*mm*vt; col=col*(1-.8*vt)[...,None]; pt=np.maximum(smoothstep(.0006,-.0006,sdbox(x+.022,y+.02,.044,.085,.008))*(z>.05),0); pc,ph,pr=fabric('felt',c['uv'],c['p'],2); col=mix(col,pc*np.array([.62,.68,.52]),pt); h=h+pt*(1.0*mm+ph); r=mix(r,.96,pt); return col,h,r,c['th'],c['sh']
    add('plastic',shut(skin_of(R,th=.006)),tint=HT,draw=draw,keep=1.2); e=R[0].copy(); v,f,u,_=tube(np.array(e)-[0,0,.001],.0032,8,closed=True); add('rubber',(v,f,u),keep=.6)
    for s in(-1,1): # side rails
        q=[]; 
        for a_,z_ in zip(np.linspace(.75,2.0,16),np.interp(np.linspace(0,1,16),[0,.5,1],[1.775,1.768,1.752])): el=np.arctan2(z_-c0[2],.105); d=np.array([s*np.sin(a_)*np.cos(el),np.cos(a_)*np.cos(el),np.sin(el)]); q.append(c0+d*(skull(d[None])[0]+.024))
        q=np.array(q); nn=q-c0; nn[:,2]*=.3; v,f,u,_=strap(q,nn,.020,7*mm,edge=3); add('plastic',(v,f,u),tint=.9,keep=.8,draw=lambda l,c:(c['col'],c['h']-1.6*mm*smoothstep(.0045,.0035,np.abs(((c['uv'][...,1]/.018)%1-.5)*.018)),c['r'],c['th'],c['sh']))
    top=c0+np.array([0,.150,.075]); d=np.array([0,.80,.60]); fr=c0+d*(skull(d[None])[0]+.024); v,f,u=rbox((.046,.012,.042),.004,3); Ms=basis(fr,(0,.86,.5)); add('metal',(place(Ms,yz(v)),f[:,::-1],u[:,::-1]),tint=.30,keep=.5); v,f,u=rbox((.024,.030,.030),.004,3); add('metal',(place(Ms,yz(v)+[0,.006,.014]),f[:,::-1],u[:,::-1]),tint=.30,keep=.5)
    # the viewer, turned up over the brow: one wide body, two eyepieces, one round lens and one square
    Mv=basis(fr+np.array([0,.030,.052]),(0,.55,.83),up=(0,-.83,.55)); v,f,u=rbox((.128,.040,.050),.012,4,.014); v[:,2]-=.10*np.abs(v[:,0])**1.2*.6; add('plastic',(place(Mv,yz(v)),f[:,::-1],u[:,::-1]),tint=(.95,.97,.90),keep=1.,draw=lambda l,c:(c['col'],c['h']-.8*mm*np.exp(-(((l[...,0]/.032+.5)%1-.5)*.032/(.7*mm))**2),c['r'],c['th'],c['sh']))
    for x in(-.033,.033):
        v,f,u=lathe([(.0002,.018),(.0135,.0182),(.0155,.0205),(.0185,.021),(.0195,.017),(.0190,-.004),(.0175,-.010)],24); add('rubber',(place(Mv,v[:,[0,1,2]]*[1,1,1]+[x,.020*0+.004,.022]),f,u),keep=.7); v,f,u=lathe([(.0002,.0192),(.0130,.0188)],20); add('glass',(place(Mv,v+[x,.004,.022]),f,u),keep=.4)
        v,f,u=lathe([(.0002,.016),(.012,.017),(.016,.022),(.0175,.016),(.0165,-.002)],20); add('rubber',(place(Mv,(v*[1,1,-1])+[x,-.002,-.020]),f[:,::-1],u[:,::-1]),keep=.6)
    v,f,u=rbox((.020,.075,.026),.005,3); add('plastic',(place(basis(c0+np.array([0,-.125,.045]),(0,-1,.35)),yz(v)*[2.6,1.4,.35]),f[:,::-1],u[:,::-1]),tint=.95,keep=.5) # counterweight and battery at the back
    q=[]; 
    for t in np.linspace(0,1,14): a_=-.2+t*2.9; el=np.arctan2(1.80-.03*np.abs(t-.4)-c0[2],.10); d=np.array([np.sin(a_)*np.cos(el),np.cos(a_)*np.cos(el),np.sin(el)]); q.append(c0+d*(skull(d[None])[0]+.028))
    v,f,u,_=tube(curve(np.array(q),40),.0022,6); add('rubber',(v,f,u),keep=.4)
    for s in(-1,1): # chin strap
        J=onebone(1,Head=.75,MJaw=.25); q=curve(np.array([[s*.092,.030,1.722],[s*.083,.040,1.655],[s*.066,.062,1.600],[s*.030,.100,1.566],[0,.118,1.560]]),18); v,f,u,_=strap(q,q-np.array([0,.02,1.62]),.016,1.6*mm); add('webbing',(v,f,u,np.repeat(J,len(v),0)),keep=.5,tint=.7); q=curve(np.array([[s*.090,-.050,1.700],[s*.080,-.015,1.655],[s*.070,.040,1.612]]),12); v,f,u,_=strap(q,q-np.array([0,.0,1.64]),.016,1.6*mm); add('webbing',(v,f,u,np.repeat(J,len(v),0)),keep=.5,tint=.7)
    v,f,u=lathe([(.0002,.0016),(.0014,.0014),(.0018,0)],8); add('led',(place(Mv,v+[.058,.012,.026]),f,u),keep=.3); g.finish(8200,dirt=.35,aod=.06)
if name=='rig': # what an operator wears over the eyes
    ey=np.array([0,.112,1.688]); n_=26; a=np.linspace(-1.12,1.12,n_); R=[]; 
    out=lambda h_,dx:np.stack([np.sin(a)*(.092+dx),.018+np.cos(a)**.8*(.118+dx)-.004*0,1.686+h_-0*a],1); prof=[(-.036,-.016),(-.044,.006),(-.045,.024),(-.040,.036),(-.020,.042),(.010,.043),(.032,.040),(.042,.030),(.044,.012),(.036,-.012)]
    for x in range(n_): pass
    G_=np.array([out(h_,dx*np.clip(1.0-.0*a,0,1)) for h_,dx in prof]); G_=G_.transpose(1,0,2); G_[:, :,1]+=0; v,f,u=rings(G_,False,True); add('plastic',(v,f,u),tint=(2.6,2.6,2.5),keep=1.,draw=lambda l,c:(np.where(((np.abs(l[...,2]-1.690)<.019)&(l[...,1]>.105))[...,None],S(18,19,22)*np.ones(3),c['col']),c['h']-.7*mm*np.exp(-((np.abs(np.abs(l[...,2]-1.690)-.021))/(.6*mm))**2)*(l[...,1]>.10),np.where((np.abs(l[...,2]-1.690)<.019)&(l[...,1]>.105),.16,.46),c['th'],c['sh']))
    q=out(-.002,-.010); rim=np.array([out(-.040,-.012),out(-.036,-.004)]); seal=np.r_[out(-.038,-.010),out(.040,-.010)[::-1]]; v,f,u,_=tube(seal,.0065,9,closed=True); add('fleece',(v,f,u),tint=.55,keep=.8)
    for sx in(-1,0,1):
        for hz_ in((-.022,.022) if sx else ()): v,f,u=lathe([(.0002,.0022),(.0042,.0020),(.0060,.0008),(.0062,-.002)],14); an_=sx*.62; q=np.array([np.sin(an_)*.133,.018+np.cos(an_)*.160,1.690+hz_*1.0]); add('glass',(place(basis(q,(np.sin(an_),np.cos(an_),0)),v),f,u),keep=.35)
    an=np.linspace(1.10,2*np.pi-1.10,40); el=np.linspace(0,1,40); q=[]; 
    for a_ in an: z_=1.690+.035*np.sin((a_-1.1)/(2*np.pi-2.2)*np.pi); e_=np.arctan2(z_-c0[2],.10); d=np.array([np.sin(a_)*np.cos(e_),np.cos(a_)*np.cos(e_),np.sin(e_)]); q.append(c0+d*(skull(d[None])[0]+.0035))
    q=np.array(q); q[0]=G_[0].mean(0)*0+[q[0][0],q[0][1],1.688]; v,f,u,_=strap(q,(q-c0)*[1,1,.2],.034,4*mm); add('plastic',(v,f,u),tint=(2.2,2.2,2.15),keep=.8); q=[]
    for t in np.linspace(0,1,24): a_=1.32-t*2.72; d=np.array([0,np.sin(a_) if 0 else np.cos(np.pi/2-a_*1.0),0.]); d=np.array([0,np.sin(a_),np.cos(a_)]); q.append(c0+d*(skull(d[None])[0]+.003))
    q=np.array(q); v,f,u,_=strap(q,q-c0,.026,1.6*mm); add('webbing',(v,f,u),tint=.55,keep=.6)
    for s in(-1,1): v,f,u=rbox((.020,.052,.034),.007,3); add('plastic',(np.stack([v[:,0]+s*.101,v[:,1]+.012,v[:,2]+1.682],1),f,u),tint=(2.4,2.4,2.3),keep=.5); v,f,u=lathe([(.0002,.010),(.012,.0095),(.0155,.006),(.016,-.004)],18); add('rubber',(place(basis([s*.106,-.016,1.664],(s,0,0)),v),f,u),keep=.5)
    v,f,u=rbox((.070,.028,.044),.010,3); add('plastic',(v+[0,-.092,1.722],f,u),tint=(2.4,2.4,2.3),keep=.6); v,f,u=lathe([(.0002,.0016),(.0014,.0014),(.0018,0)],8); add('led',(v@np.array([[1,0,0],[0,0,-1],[0,1,0.]]).T*1+[.024,-.1068,1.735],f,u),keep=.3); q=curve(np.array([[.030,-.100,1.702],[.034,-.112,1.64],[.028,-.120,1.56],[.05,-.150,1.46],[.06,-.165,1.36]]),24); v,f,u,_=tube(q,.0032,7,w=np.concatenate([onebone(8,Head=1.),onebone(8,Neck=.6,Spine2=.4),onebone(8,Spine2=1.)])); add('rubber',(v,f,u,_),keep=.4); g.finish(6000,dirt=.12,aod=.06)
