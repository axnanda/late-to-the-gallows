# vests.py <belt|rig|plates>
import sys; sys.path.insert(0,sys.path[0]); from gear import *
name=sys.argv[1]; g=Gear('vest-'+name,(2048,1024)); b=g.b; S_,Z=body_surface(); full=np.linspace(-np.pi,np.pi,97)
def belt(z,wid,kind,tint,th=2.6*mm,buck='roller',tilt=-.012,out=.0025,seed=0):
    p,n,w=ring_path(S_,z,full[:-1],tilt=tilt,out=out+.0015); w=np.stack([gaussian_filter1d(w[:,k],3,mode='wrap') for k in range(57)],1); v,f,u,ww=strap(p,n,wid,th,w,closed=True,resample=False); g.add(kind,(v,f,u,ww),tint=tint,keep=1.1); i=48; M=basis(p[i]+n[i]*(th+.001),n[i]); return p,n,w,M
from scipy.ndimage import gaussian_filter1d
def on(p,ang): i=int(round((ang+np.pi)/(2*np.pi)*96))%96; return i
if name=='belt':
    p,n,w,M=belt(1.000,.046,'leather',(.95,.85,.75)); v,f,u=buckle(.050,.056); g.add('metal',(place(M,v),f,u,np.repeat(w[48][None],len(v),0)),tint=(.85,.72,.52),keep=.7)
    # the free end of the belt, a little loose
    i0=on(p,.10); q=np.array([p[(i0+j)%96]+n[(i0+j)%96]*(.0058+.0015*np.sin(j)) for j in range(9)]); v,f,u,ww=strap(q,np.array([n[(i0+j)%96] for j in range(9)]),.044,2.4*mm,np.array([w[(i0+j)%96] for j in range(9)])); g.add('leather',(v,f,u,ww),tint=(.95,.85,.75),keep=.7)
    def hang(ang,size,dz,**k): i=on(p,ang); a=p[i]; return pouch(g,Surf_flat(a-[0,0,-dz],n[i],w[i]),a+[0,0,dz],size,w=w[i],**k)
    class Surf_flat:
        def __init__(s,p_,n_,w_): s.p,s.n,s.w=p_,n_,w_
        def near(s,q): return np.array(q)+0*s.n,np.array([s.n]),np.array([s.w])
    hang(-.62,(.088,.105,.042),-.018,kind='canvas',tint=(1.,.95,.82),flap=.50,seed=1,buttons='brass',out=.004); hang(-1.12,(.088,.105,.040),-.018,kind='canvas',tint=(1.,.95,.82),flap=.50,seed=2,buttons='brass',out=.004); hang(.66,(.115,.120,.048),-.024,kind='canvas',tint=(1.,.95,.82),flap=.46,seed=3,buttons='brass',out=.004)
    # canteen in a wool cover, right behind the hip
    i=on(p,2.15); a=p[i]; an=np.linspace(0,2*np.pi,33)[:-1]; R=[]; Ht=.176; cs=lambda z:(1-np.clip(np.abs(2*z/Ht),0,.999)**3.2)**(1/2.6); ax_,ay_=.066,.031
    for t_ in np.sin(np.linspace(-np.pi/2,np.pi/2,17)): s=max(cs(t_*Ht/2),.05); R.append(np.stack([np.cos(an)*ax_*s,np.sin(an)*ay_*s,np.full(32,t_*Ht/2)],1))
    v,f,u=rings(np.array(R)); Mc=basis(a+n[i]*.037+[0,0,-.055],n[i]); q=yz(v); g.add('felt',(place(Mc,q),f[:,::-1],u[:,::-1],np.repeat(w[i][None],len(v),0)),tint=(.62,.66,.50),local=v,draw=lambda l,c:(c['col'],c['h'],c['r'],np.maximum(c['th'],stitch(np.abs(l[...,1]),l[...,2]+l[...,0],2*mm,4*mm,2.6*mm,.4*mm)[0]),np.maximum(c['sh'],np.exp(-(l[...,1]/(1.6*mm))**2)))); v,f,u=lathe([(.0002,.030),(.011,.029),(.0135,.026),(.0138,.006),(.0125,.003),(.0125,-.012)],18); Mk=Mc.copy(); Mk[:3,:3]=np.stack([Mc[:3,0],-Mc[:3,2],Mc[:3,1]],1); Mk[:3,3]=Mc[:3,3]+[0,0,Ht/2]; g.add('plastic',(place(Mk,v),f,u,np.repeat(w[i][None],len(v),0)),keep=.6)
    for s in(-1,1): # two straps right round the bottle, hanging from the belt
        th_=np.linspace(0,2*np.pi,49)[:-1]; x=s*.030; zz=np.sin(th_)*Ht/2*.97; k=np.array([max(cs(z_)**2-(x/ax_)**2,.0)**.5 for z_ in zz]); q=np.stack([0*th_+x,np.sign(np.cos(th_))*k*ay_,zz],1); 
        for _ in range(3): q=(np.roll(q,1,0)+2*q+np.roll(q,-1,0))/4
        nn=q*[0,1/ay_**2,1/(Ht/2)**2]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; q=q+nn*.0022; q,nn=yz(q),yz(nn); v,f,u,ww=strap(place(Mc,q),nn@Mc[:3,:3].T,.016,1.5*mm,np.repeat(w[i][None],48,0),closed=True,resample=False); g.add('webbing',(v,f,u,ww),keep=.5,tint=(.95,.9,.75))
    v,f,u=bag(.085,.075,.007,bev=.003,puff=0,wr=0); g.add('webbing',put(basis(a+n[i]*.006+[0,0,-.030],n[i]),(v,f,u),w[i]),keep=.4,tint=(.95,.9,.75))
    # sheath knife, left hip
    i=on(p,-1.72); a=p[i]; Mk=basis(a+n[i]*.012+[0,0,-.112],n[i],up=(0,.10,1)); v,f,u=bag(.044,.150,.016,bev=.007,res=.012,puff=.1,wr=.0008); q=v.copy(); q[:,0]*=1-.45*np.clip(-v[:,2]/.075,0,1)**2; g.add('leather',put(Mk,(q,f,u),w[i]),local=v,edge=(.044,.150,.008,3.5*mm),tint=(.8,.7,.6)); v,f,u=lathe([(.0002,.128),(.009,.127),(.0125,.120),(.0118,.100),(.0128,.075),(.0112,.050),(.0125,.030),(.010,.022)],16); v=v*[1.05,.72,1]; Mh=np.eye(4); Mh[:3,0],Mh[:3,1],Mh[:3,2],Mh[:3,3]=Mk[:3,0],-Mk[:3,2],Mk[:3,1],Mk[:3,3]+Mk[:3,1]*.050; g.add('horn',(place(Mh,v),f,u,np.repeat(w[i][None],len(v),0)),keep=.8); q=np.array([a+n[i]*(.0135+.004*np.sin(t*3))+[0,0,.028-.085*t] for t in np.linspace(0,1,8)]); v,f,u,ww=strap(q,np.repeat(n[i][None],8,0),.030,2.4*mm,np.repeat(w[i][None],8,0)); g.add('leather',(v,f,u,ww),tint=(.8,.7,.6),keep=.5)
    g.thread=np.array([1.25,1.15,.9]); g.c=[(S_.V,S_.F)]; g.finish(11000)
if name in('rig','plates'):
    from mathutils import Vector as V3
    sho=lambda x,s: 0
    TO=S_.__dict__.get('_torso') or Torso(S_); S_._torso=TO
    def over_shoulder(x0,x1,xb,z0,z1,wid,kind,tint,th=2.6*mm,out=.003,y0=None,pad=None):
        """from the front (x0,z0) over the shoulder (x1) to the back (xb,z1)"""
        P_,N_,w_=TO.path([[x0,.25,z0],[x0*.45+x1*.55,.20,1.40],[x1,.10,1.50],[x1*1.02,-.02,1.58],[x1*.98,-.13,1.50],[x1*.6+xb*.4,-.22,1.38*.5+z1*.5],[xb,-.25,z1]],50,out); v,f,u,ww=strap(P_,N_,wid,th,w_); g.add(kind,(v,f,u,ww),tint=tint,keep=1.)
        if pad: a,b__=pad; v,f,u,ww=strap(P_[a:b__]+N_[a:b__]*(-.0015),N_[a:b__],wid*1.7,8*mm,w_[a:b__],edge=6,taper=[(0,.75),(.12,1),(.88,1),(1,.75)]); g.add('cordura',(v,f,u,ww),tint=np.array(tint)*.92,keep=1.)
        return P_,N_,w_
    CT=(.92,.96,.86); mean_w=lambda W_: np.asarray(W_).mean(0)
if name=='rig':
    z=1.215; p,n,w=ring_path(S_,z,full[:-1],tilt=0,out=.0035,cinch=.012); w=np.stack([gaussian_filter1d(w[:,k],3,mode='wrap') for k in range(57)],1); f_=np.r_[np.arange(27,70)]; v,f,u,ww=strap(p[f_],n[f_],.145,4.5*mm,w[f_],resample=False); g.add('cordura',(v,f,u,ww),tint=CT,keep=1.1); bk=np.r_[np.arange(68,96),np.arange(0,29)]; v,f,u,ww=strap(p[bk]-[0,0,.03],n[bk],.034,2.2*mm,w[bk],resample=False); g.add('webbing',(v,f,u,ww),keep=.8); 
    F_=lambda i:type('F',(),dict(near=lambda s,q:(np.array(q),np.array([n[i]]),np.array([w[i]]))))()
    for k_,ang in enumerate((-.30,0,.30)): 
        i=int(round((ang+np.pi)/(2*np.pi)*96)); a=p[i]+n[i]*.004; pouch(g,F_(i),a+[0,0,.004],(.076,.150,.036),tint=CT,flap=.36,seed=k_,w=w[i],strapped=True,puff=.05,ft=.96)
        for x in(-.018,.018): # the tops of two magazines
            v,f,u=rbox((.026,.020,.05),.004,2); M=basis(a+n[i]*.018+[0,0,.066],n[i]); q=yz(v+[x*0,0,0])+[x,0,0]; g.add('plastic',(place(M,q),f[:,::-1],u[:,::-1],np.repeat(w[i][None],len(v),0)),keep=.4,tint=.8)
    for k_,(ang,s) in enumerate(((-.78,(.098,.135,.055)),(.78,(.098,.135,.055)))): i=int(round((ang+np.pi)/(2*np.pi)*96)); pouch(g,F_(i),p[i]+n[i]*.004,s,tint=CT,flap=.40,seed=5+k_,w=w[i],puff=.14,strapped=True)
    i=int(round((-1.16+np.pi)/(2*np.pi)*96)); M,ww_,c=pouch(g,F_(i),p[i]+n[i]*.004+[0,0,.02],(.066,.135,.042),tint=CT,flap=0,seed=8,w=w[i]); v,f,u=rbox((.056,.034,.15),.006,3); g.add('plastic',put(np.array(c)+np.array([[0,0,0,0]]*2+[[0,0,0,.045]]+[[0,0,0,0]]),(v,f,u),w[i]),keep=.6); t=c[:3,3]+[0,0,.115]; v,f,u,ww=tube(np.array([t+[.014,0,0],t+[.014,0,.04],t+[.015,-.002,.09],t+[.017,-.006,.14]]),np.array([.0065,.005,.0042,.004]),8,np.repeat(w[i][None],4,0)); g.add('rubber',(v,f,u,ww),keep=.5)
    for s in(-1,1): over_shoulder(s*.115,s*.120,s*.055 if 0 else -s*.075,1.285,1.200,.040,'webbing',(.95,1.,.9),pad=(12,31)); 
    g.c=[(S_.V,S_.F)]; g.finish(13000)
if name=='plates':
    T2=(.86,.90,.80)
    def plate(side,wd,ht,zc,th,seed): # a stiff bag over a plate: curved with the chest, corners cut at the top
        nx,nz=22,26; U_,Vv=np.meshgrid(np.linspace(-1,1,nx+1),np.linspace(-1,1,nz+1)); x=U_*wd/2*(1-.30*smoothstep(.42,1.,Vv)*1.); zz=zc+Vv*ht/2; prof=[]; 
        ys=[]; 
        for zq in np.linspace(zc-ht/2,zc+ht/2,9):
            h_=S_.t3.ray_cast(V3((0.03,side*.5,zq)),V3((0,-side,0)),1.); ys.append(np.array(h_[0])[1])
        A_=np.polyfit(np.linspace(zc-ht/2,zc+ht/2,9),ys,1); yb=np.polyval(A_,zz); yb=yb-side*1.35*x**2; d=0
        for a,b__ in zip(x.ravel()[::3],zz.ravel()[::3]):
            h_=S_.t3.ray_cast(V3((a,side*.5,b__)),V3((0,-side,0)),1.)
            if h_[0] is not None: d=max(d,(np.array(h_[0])[1]-(np.polyval(A_,b__)-side*1.35*a*a))*side)
        yb=yb+side*(min(d,.030)+.001); e=np.minimum(np.minimum(1-np.abs(U_),1-np.abs(Vv))/.10,1); f0=np.stack([x,yb+side*th*np.sqrt(np.clip(1-(1-e)**2,0,1))+side*.0015*noise(np.c_[x.ravel(),zz.ravel(),0*x.ravel()],22,2,seed).reshape(x.shape)*e,zz],-1); b0=np.stack([x,yb-side*.004*e,zz],-1); id_=lambda j,i:j*(nx+1)+i; F=[]
        for j in range(nz):
            for i in range(nx): q=[id_(j,i),id_(j,i+1),id_(j+1,i+1),id_(j+1,i)]; q=q if side<0 else q[::-1]; F+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
        v=np.r_[f0.reshape(-1,3),b0.reshape(-1,3)]; o_=(nx+1)*(nz+1); F=np.array(F); F=np.r_[F,F[:,::-1]+o_]; uvv=np.stack([x.ravel(),zz.ravel()],1); u=np.r_[uvv,uvv+[wd*1.1,0]][F]; key=np.round(v*2e4).astype(int); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); v=v[ix]; F=inv.ravel()[F]; ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); F=F[ok]; u=u[ok]; _,_,w_=S_.near(v); w1=w_.mean(0); wl=w_*.25+w1*.75
        rows=np.arange(-.10,.075,.038)
        def draw(l,c):
            n_=c['N']; fr=n_[...,1]*side>.45; col,h,r,th_,sh=c['col'],c['h'],c['r'],c['th'],c['sh']; z_=l[...,2]-zc; xx=l[...,0]
            for q in rows:
                t=np.abs(z_-q); k=(t<.0125)&fr&(np.abs(xx)<wd*.44*(1-.25*(q>.03))); c2,h2,r2=fabric('webbing',np.stack([z_,xx],-1),c['p'],3); col=np.where(k[...,None],c2*np.array(T2)*1.02,col); h=np.where(k,h2+1.3*mm+.4*mm*np.cos(np.clip(((xx/.038+.5)%1-.5),-1,1)*np.pi*2)*.5,h); tk=(np.abs((xx/.038+.5)%1-.5)*.038<1.0*mm)&k; th_=np.where(tk,.8,th_); h=np.where(tk,h-.9*mm,h); sh=np.maximum(sh,fr*np.exp(-((t-.0135)/(1.2*mm))**2)*.8)
            return col,h,r,th_,sh
        g.add('cordura',(v,F,u,wl),tint=T2,local=v,draw=draw,keep=1.2,dens=1.1); return yb,w1,A_,d
    yF,wF,AF,dF=plate(1,.265,.330,1.245,.030,1); yB,wB,AB,dB=plate(-1,.275,.350,1.255,.030,2); front=lambda x,z:np.array([x,np.polyval(AF,z)-1.35*x*x+min(dF,.03)+.031,z]); nF=lambda x:np.array([2.7*x,1,0])/np.linalg.norm([2.7*x,1,0])
    FF=lambda x:type('F',(),dict(near=lambda s,q:(np.array(q),np.array([nF(x)]),np.array([wF]))))()
    for k_,x in enumerate((-.084,0,.084)): 
        a=front(x,1.170); pouch(g,FF(x),a,(.078,.135,.034),tint=T2,flap=.0,seed=k_,w=wF,puff=.04); q=np.array([a+nF(x)*(.020+.018*np.sin(np.pi*t*.5))+[0,0,.075-.055*t] for t in np.linspace(0,1,8)]); 
        for dx in(-.017,.017):
            v,f,u=rbox((.027,.022,.062),.004,2); M=basis(a+nF(x)*.017+[0,0,.062],nF(x)); g.add('plastic',(place(M,yz(v)+[dx,0,0]),f[:,::-1],u[:,::-1],np.repeat(wF[None],len(v),0)),keep=.4,tint=.8)
        v,f,u,ww=strap(q,np.repeat(nF(x)[None],8,0),.020,1.8*mm,np.repeat(wF[None],8,0)); g.add('webbing',(v,f,u,ww),keep=.5)
    pouch(g,FF(-.03),front(-.035,1.335),(.125,.070,.022),tint=T2,flap=.5,seed=6,w=wF,puff=.10); pouch(g,FF(.08),front(.085,1.330),(.052,.085,.030),tint=T2,flap=.42,seed=7,w=wF,strapped=True)
    back=lambda x,z:np.array([x,np.polyval(AB,z)+1.35*x*x-min(dB,.03)-.031,z]); nB=np.array([0,-1.,0]); FB=type('F',(),dict(near=lambda s,q:(np.array(q),np.array([nB]),np.array([wB]))))(); pouch(g,FB,back(0,1.19),(.185,.150,.045),tint=T2,flap=.36,seed=9,w=wB,puff=.12)
    # sides: two wide bands from plate to plate, shoulders: padded straps
    for s in(-1,1):
        for z_,wid in((1.175,.055),(1.105,.055)): an=np.linspace(s*.66,s*2.48,30); p,n,w=ring_path(S_,z_,an,out=.004,cinch=.012); k=np.linspace(0,1,30); p[0]+=n[0]*.0; w=np.stack([gaussian_filter1d(w[:,j],3) for j in range(57)],1); v,f,u,ww=strap(p,n,wid,5*mm,w); g.add('cordura',(v,f,u,ww),tint=np.array(T2)*.94,edge=None,keep=.8)
        over_shoulder(s*.090,s*.108,s*.092,1.385,1.395,.044,'cordura',T2,th=4*mm,pad=(9,34))
    pouch(g,type('F',(),dict(near=lambda s,q:(np.array(q),np.array([[-.95,.31,0]]),np.array([wF]))))(),ring_path(S_,1.14,np.array([-1.25,-1.24]),out=.002)[0][0],(.070,.130,.042),tint=T2,flap=.0,seed=11,puff=.08,w=ring_path(S_,1.14,np.array([-1.25,-1.24]))[2][0])
    g.c=[(S_.V,S_.F)]; g.finish(14000)
