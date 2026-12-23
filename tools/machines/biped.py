# The humanoid. Drives, limbs and torso shells: Fourier N1 (Apache-2.0), stretched to our skeleton (1.24 -> 1.76 m, slimmer), its head, camera, hands and badge left out.
# Ours: sensor head, neck, hands, chest plate and limb guards, battery, radio, folding aerial, lamps, cables, the insides behind the chest plate.
from cadin import *
def align(a,b):
    a=np.asarray(a,float)/np.linalg.norm(a); b=np.asarray(b,float)/np.linalg.norm(b); c=np.cross(a,b); s=np.linalg.norm(c); return np.eye(3) if s<1e-9 else axis(c,np.arctan2(s,a@b))
def limb(s0,s1,d0,d1,k,pre=np.eye(3),kz=None):
    """source limb s0->s1 onto d0->d1: along it by the ratio of lengths, across it by k; pre turns the source first"""
    s0,s1,d0,d1=[np.asarray(x,float) for x in(s0,s1,d0,d1)]; a=pre@(s1-s0); L=np.linalg.norm(d1-d0)/np.linalg.norm(a); u=a/np.linalg.norm(a); S=np.eye(3)*k+(L-k)*np.outer(u,u)
    if kz: z=np.array([0,0,1.]); z=z-u*(z@u); z/=np.linalg.norm(z); S=S+(kz-k)*np.outer(z,z)
    R=align(a,d1-d0)@S@pre; m=np.eye(4); m[:3,:3]=R; m[:3,3]=d0-R@s0; return m
R15=axis([0,1,0],np.radians(15)); DOWN=axis([1,0,0],-np.pi/2)
UA=limb((.176,.985,0),(.176,.775,0),(.23912,1.43255,.00952),(.23265,1.11755,-.01463),1.27,R15); FA=limb((.176,.775,0),(.176,.775,-.188),(.23265,1.11755,-.01463),(.26715,.85755,.01754),1.22,R15@DOWN)
TH=limb((.12,.614,0),(.12,.325,0),(.11,.91255,.02),(.11,.48755,.07),1.20,kz=1.28); SH=limb((.12,.325,0),(.12,.045,0),(.11,.48755,.07),(.11,.06255,.02),1.22,kz=1.30)
FT=M(np.diag([1.22,1.41,1.22]),(.11-.12*1.22,.06255-.045*1.41,.02)); TO=M(np.diag([1.33,1.401,1.30]),(0,.9126-.614*1.401,.012)); PE=M(np.diag([1.02,1.401,1.22]),(0,.9126-.614*1.401,.016))
def strip(name,bone,R,A,B,D,mat='rubber',h=.0009,close=True,both=True):
    """a thin gasket laid on a surface: A and B are the two edges, seen from outside along D. It covers the narrow groove between two shells, which thinning would tear into splinters"""
    hit=[]
    for q in(A,B): t,d,_,_=R.hit(q,D); d=np.where(t<0,np.nan,d); m=np.nanmedian(np.stack([np.roll(d,k) for k in range(-2,3)]),0); d=np.where(np.isnan(d)|(np.abs(d-m)>.0012),m,d); hit.append(q+D*d[:,None])
    a,b=hit; w=b-a; P=np.stack([a+D*.0016,a+w*.18-D*h,b-w*.18-D*h,b+D*.0016],1); n=len(a); v=P.reshape(-1,3); F=[]
    for i in range(n):
        j=(i+1)%n
        for k in range(3): p,q,r,s=i*4+k,j*4+k,j*4+k+1,i*4+k+1; F+=[(p,q,r),(p,r,s)]
    F=np.array(F); fn=np.cross(v[F[:,1]]-v[F[:,0]],v[F[:,2]]-v[F[:,0]]); F=F[:,::-1] if (fn*np.repeat(-D,6,0)).sum()<0 else F
    g=Build('biped/'+name,place=[(bone,np.eye(4))]+([(bone.replace('_R','_L'),FLIP)] if both else [])); g.add((v,F),mat); return g.out()
def gasket(name,bone,R,c,n,r0,r1,w=.0052,m=36,**k):
    """finds the round groove between r0 and r1 around the axis c,n and covers it"""
    n=np.array(n,float); n/=np.linalg.norm(n); x,y=[q[0] for q in frame(n[None])]; a=np.arange(m)/m*2*np.pi; e=x*np.cos(a)[:,None]+y*np.sin(a)[:,None]; rs=np.arange(r0,r1,.00012); Z=[]
    for r in rs: t,d,_,_=R.hit(np.array(c)+n*.14+r*e,np.broadcast_to(-n,e.shape)); Z.append(np.where(t<0,9.,d))
    Z=np.array(Z); k5=6; g=np.zeros(Z.shape); g[k5:-k5]=Z[k5:-k5]-(Z[:-2*k5]+Z[2*k5:])/2; g[np.abs(g)>.02]=0; i=g.argmax(0); ok=g.max(0)>.0003; r=rs[i]; H=np.stack([np.ones(m),np.cos(a),np.sin(a),np.cos(2*a),np.sin(2*a)],1)
    for _ in range(4): f=H@np.linalg.lstsq(H[ok],r[ok],rcond=None)[0]; ok&=np.abs(f-r)<(.004,.002,.0012,.0012)[_]
    print('  gasket',name,'found',ok.sum(),'of',m,'r %.1f..%.1f mm'%(f.min()*1000,f.max()*1000)); 
    if ok.sum()<m*.35: return None
    O_=np.array(c)+n*.14; return strip(name,bone,R,O_+(f-w/2)[:,None]*e,O_+(f+w/2)[:,None]*e,np.broadcast_to(-n,e.shape).copy(),**k)
def limbs():
    O,J=n1(); out=[]
    def add(body,bone,T,tris,M_,rest='anod',skip=(),both=True,err=.0014,small=.009,name=None,post=None):
        v,f=join([(x[1],x[2]) for x in O[body] if not post or post(x[0])]); v,f=weld(v,f,2e-5); c=components(v,f); v2=v@T[:3,:3].T+T[:3,3]; place=[(bone,np.eye(4))]+([(bone.replace('_R','_L'),FLIP)] if both else []); todo={}
        for i in range(c.max()+1):
            if i in skip: continue
            todo.setdefault(M_.get(i,rest),[]).append(i)
        A={k:0. for k in todo}; S={}; dull=lambda k:k in('anod','frame','alu')
        for k,l in todo.items():
            g=f[np.isin(c,l)]; S[k]=g
        # seen from outside with everything of this body standing
        allf=np.concatenate(list(S.values())); own=np.concatenate([np.full(len(g),j) for j,g in enumerate(S.values())]); s,s2,fl=seen(v2,allf,n=28); ok=cull(v2,allf,np.where(fl,1,s),.02); allf=np.where(fl[:,None],allf[:,::-1],allf); ar=fnormal(v2,allf)[1]*np.maximum(s,.04)**.5
        w=np.array([ar[(own==j)&ok].sum() for j in range(len(S))])**.8*np.array([.6 if dull(k) else 1. for k in S]); w/=w.sum()
        for j,k in enumerate(S):
            g=allf[(own==j)&ok]
            if len(g)<8 or w[j]<.004: continue
            q=cadpiece('biped/'+(name or bone),*prune(v2,g),MAT[k],place,int(tris*w[j]*.82),err*(2.2 if dull(k) else 1.15),small*(1.7 if dull(k) else 1),vis=False); out.append(q)
    K=dict
    add('base_link','pelvis',PE,1100,{0:'frame',2:'anod',19:'anod',8:'alu',4:'alu',5:'alu'},both=False,err=.0016)
    add('waist_yaw_link','waist',TO,360,{0:'shell2',1:'frame'},both=False)
    add('torso_link','chest',TO,4300,{1:'shell',11:'shell',3:'shell2',6:'nylon',0:'frame',8:'black',9:'black'},skip=(4,5,7),both=False,err=.0013)
    add('right_thigh_pitch_link','hipA_R',TH,640,{11:'shell2',24:'alu'}); add('right_thigh_roll_link','hipB_R',TH,760,{2:'shell2',8:'alu',5:'alu',3:'anod'})
    add('right_thigh_yaw_link','thigh_R',TH,1600,{0:'shell',9:'black',5:'black',2:'anod'},skip=(1,),err=.0011); add('right_shank_pitch_link','shin_R',SH,1700,{0:'shell2',3:'black',21:'black',1:'shell',4:'alu',10:'alu'},err=.0012)
    add('right_foot_roll_link','ankle_R',FT,130,{},'alu')
    add('right_upper_arm_pitch_link','shoulderB_R',UA,900,{0:'anod',1:'black'}); add('right_upper_arm_roll_link','upperarm_R',UA,1300,{0:'shell'},err=.0010); add('right_upper_arm_yaw_link','upperarm_R',UA,900,{0:'shell'},err=.0010)
    add('right_lower_arm_pitch_link','elbow_R',FA,1050,{0:'shell2',14:'alu'},skip=(4,2),err=.0010); add('right_hand_yaw_link','forearm_R',FA,1000,{0:'shell',2:'black',3:'alu',1:'anod'},err=.0010)
    # gaskets over the narrow grooves between shells
    def rays(*l):
        V=[]
        for b,T,ids in l: v,f=join([(x[1],x[2]) for x in O[b]]); v,f=weld(v,f,2e-5); f=f[np.isin(components(v,f),ids)]; V.append((v@T[:3,:3].T+T[:3,3],f))
        return Rays(*join(V)),V
    r1,V=rays(('right_upper_arm_roll_link',UA,(0,)),('right_upper_arm_yaw_link',UA,(0,))); ax=np.array([.26,-.075,.96]); el=FA[:3,0]
    out+=[q for q in(gasket('sealA','upperarm_R',r1,(.235,1.435,-.0095),-ax,.034,.049),gasket('sealB','upperarm_R',r1,(.235,1.435,-.0095),ax,.034,.049),gasket('sealC','elbow_R',rays(('right_lower_arm_pitch_link',FA,(0,)))[0],(.23265,1.11755,-.01463),el,.030,.050),gasket('sealD','elbow_R',rays(('right_lower_arm_pitch_link',FA,(0,)))[0],(.23265,1.11755,-.01463),-el,.030,.050)) if q]
    d=np.array([.23265,1.11755,-.01463])-[.23912,1.43255,.00952]; L=np.linalg.norm(d); d/=L; o=np.array([.23912,1.43255,.00952]); v,f=V[1]; p=v[np.unique(f)]; s0=np.percentile((p-o)@d,.4); u,w=[q[0] for q in frame(d[None])]; a=np.arange(30)/30*2*np.pi; e=u*np.cos(a)[:,None]+w*np.sin(a)[:,None]; mid=o+d*s0+(p[np.abs((p-o)@d-s0)<.01].mean(0)-o-d*s0)*1.; mid=mid-d*((mid-o)@d-s0); out.append(strip('sealE','upperarm_R',r1,mid+e*.09-d*.0030,mid+e*.09+d*.0034,-e)); print('  arm seam at %.3f of %.3f'%(s0,L))
    # foot: the maker's plate, sole of rubber below
    v,f=join([(x[1],x[2]) for x in O['right_foot_pitch_link']]); v=v@FT[:3,:3].T+FT[:3,3]; q=cadpiece('biped/foot_R',v,f,lambda c,n,lv,lf:np.where(c[:,1]<.0195,MAT['rubber'],MAT['anod']).astype(np.uint8),[('foot_R',np.eye(4)),('foot_L',FLIP)],430,.0016); out.append(q); return out
HEAD=Body([(1.628,.030,.040,-.030,2.6),(1.634,.047,.058,-.034,2.8),(1.650,.0600,.0740,-.040,3.0),(1.680,.0690,.0870,-.044,3.2),(1.715,.0735,.0930,-.045,3.2),(1.745,.0730,.0920,-.044,3.0),(1.766,.0650,.0820,-.042,2.8),(1.780,.0480,.0600,-.040,2.6),(1.786,.022,.026,-.038,2.4)])          # (the first head; its measures are kept for the bench)
def head():
    """No face and no skull: an instrument box that tilts in a yoke, as on inspection robots. Slanted window with two cameras, a heat camera and an infrared lamp, rain hood, spinning ranger on top, guard hoop, cooling fins."""
    h=Build('biped/head','head'); SIDE=np.array([[0,0,-1.],[0,1,0],[1,0,0]]).T                                           # outline drawn as (forward, up), pushed out along x
    def side(poly,w,mat,x=0,b=.004,holes=(),**k): h.add(plate(np.array(poly,float),w,holes,b),mat,(x,0,0),SIDE,**k)
    core=[(.076,1.6400),(.0985,1.7500),(.0860,1.7640),(-.0620,1.7640),(-.0800,1.7440),(-.0800,1.6620),(-.0580,1.6360),(.0560,1.6300)]; side(core,.118,'black',b=.0050)
    for m in(1,-1): side([(.0700,1.6480),(.0900,1.7480),(.0800,1.7600),(-.0560,1.7600),(-.0720,1.7420),(-.0720,1.6680),(-.0520,1.6440),(.0480,1.6380)],.0065,'shell',m*.0625,.0022,[slot(.052,.0075,(-.012,1.7410),3),slot(.052,.0075,(-.012,1.7270),3)])      # cheek plates with cooling slots
    # hood: a folded sheet, longer than the box, that keeps rain off the glass
    R=toward((0,1,.07)); hood=np.array([(-.0700,-.1080),(-.0480,-.1290),(.0480,-.1290),(.0700,-.1080),(.0700,.0720),(.0540,.0900),(-.0540,.0900),(-.0700,.0720)]); h.add(plate(hood*[1,-1],.0042,b=.0012),'shell',(0,1.7705,0),axis([1,0,0],-np.pi/2-.045))
    for m in(1,-1): h.box((.0035,.0150,.176),(m*.0692,1.7640,-.012),'shell',.0010,(-2.6,0,0))
    h.screws([(m*.050,1.7735,z) for m in(1,-1) for z in(-.085,.060)],(0,1,0),.0032)
    # window: a slanted frame, glass sunk in it
    tilt=np.arctan2(.0225,.1100); F=axis([1,0,0],tilt)                                                                     # front leans forward at the top
    at=lambda x,y,z=0: np.array([0,1.6960,-.0880])+F@np.array([x,y,-z]); T0=h.T.copy(); 
    fr=np.array(chamfer(.106,.090,.012)); h.add(plate(fr,.0100,[chamfer(.092,.074,.009)],.0016),'anod',at(0,0,.0040),F@axis([0,1,0],np.pi)); h.add(cbox((.094,.076,.004),.001),'black',at(0,0,.0010),F)
    d=F@np.array([0,0,-1.])
    for x,y,r in((-.0265,.0150,.0125),(.0265,.0150,.0125)): h.eye(at(x,y,.0075),d,r,depth=.0055,hood=.0045)
    h.eye(at(.0180,-.0205,.0070),d,.0092,'copper',depth=.0050,hood=.0040); h.turn([(.0105,-.003),(.0105,.0030),(.0090,.0042),(.0086,.0016),(0,.0016)],at(-.0200,-.0205,.0050),d,'anod',16)
    for a in range(7): t=a*2*np.pi/6; q=(0,0) if a==6 else (.0052*np.cos(t),.0052*np.sin(t)); h.turn([(.0019,0),(.0015,.0013),(0,.0018)],at(-.0200+q[0],-.0205+q[1],.0066),d,'red' if a==6 else 'glass',6)
    h.box((.016,.0040,.003),at(0,.0150,.0058),'black',.0008,F); h.screws([at(x*.0465,y*.0385,.0088) for x in(1,-1) for y in(1,-1)],d,.0024)
    # lamps that tell who drives: a bar under the hood across the front, one on each side, one behind
    h.box((.066,.0072,.0060),(0,1.7625,-.1055),'lamp',.0018,(-4,0,0)); h.box((.074,.0110,.0050),(0,1.7610,-.1010),'black',.0015,(-4,0,0))
    for m in(1,-1): h.box((.0036,.0085,.058),(m*.0668,1.7530,-.030),'lamp',.0014); h.box((.0030,.0125,.064),(m*.0660,1.7530,-.030),'black',.0012)
    h.box((.062,.0085,.0050),(0,1.7480,.0815),'lamp',.0016); [h.box((.090-.004*abs(q-3),.0024,.018),(0,1.6690+q*.0098,.0855),'alu',.0008) for q in range(7)]
    # yoke
    for m in(1,-1):
        P=np.array([(-.030,1.6100),(.024,1.6100),(.026,1.6550),(.021,1.6980),(.010,1.7100),(-.010,1.7100),(-.021,1.6980),(-.030,1.6550)]); h.add(plate(P,.0070,[slot(.020,.030,(-.002,1.6430),3)],.0018),'anod',(m*.0785,0,-.006),SIDE)
        h.turn([(.0190,-.003),(.0190,.0060),(.0165,.0085),(.0150,.0085),(.0140,.0060),(.0070,.0060),(.0062,.0078),(0,.0078)],(m*.0820,1.6900,-.006),(m,0,0),'shell2',18); h.screws([(m*.0880,1.6900+.0112*np.sin(t),-.006+.0112*np.cos(t)) for t in np.arange(4)*np.pi/2+.5],(m,0,0),.0018)
    h.box((.164,.0120,.046),(0,1.6080,-.006),'anod',.0030); h.turn([(.034,0),(.034,.014),(.030,.018),(0,.018)],(0,1.5960,-.006),(0,1,0),'black',18)
    # ranger: a glass drum between two caps
    h.turn([(.0370,0),(.0370,.0060),(.0340,.0080),(0,.0080)],(0,1.7760,-.020),(0,1,0),'anod',20); h.turn([(.0325,0),(.0325,.0270),(0,.0270)],(0,1.7830,-.020),(0,1,0),'glass',20); h.turn([(.0350,0),(.0350,.0060),(.0300,.0110),(.0120,.0125),(0,.0125)],(0,1.8090,-.020),(0,1,0),'shell2',20)
    # guard hoop over the top, cable from the back of the box
    h.tube([(.0865,1.7120,.010),(.0865,1.7700,.012),(.0820,1.8100,.010),(.0620,1.8330,.004),(0,1.8385,.002),(-.0620,1.8330,.004),(-.0820,1.8100,.010),(-.0865,1.7700,.012),(-.0865,1.7120,.010)],.0046,'steel',6,4)
    h.cable([(.030,1.6660,.088),(.034,1.6500,.104),(.026,1.6260,.090),(.018,1.6080,.056)],.0042,ends=False); h.plug((.030,1.6720,.086),(0,0,1),.0060,.016)
    n=Build('biped/neck','neck')                                                                                              # bellows, two push rods, cable loom
    n.turn(sum([[(.0400,k*.0180),(.0465,k*.0180+.0060),(.0465,k*.0180+.0085)] for k in range(8)],[])+[(.0400,.1440)],(0,1.4900,-.004),(0,1,-.055),'rubber',14)
    n.cyl((0,1.470,-.003),(0,1.644,-.014),.0360,'black',.002,12); n.turn([(.052,0),(.052,.012),(.046,.018),(.034,.018)],(0,1.4560,-.002),(0,1,0),'anod',22)
    for m in(1,-1): n.cyl((m*.052,1.500,-.036),(m*.045,1.636,-.056),.0045,'steel',.001,6); n.turn([(.0075,-.006),(.0085,0),(.0075,.006)],(m*.052,1.500,-.036),(1,0,0),'black',10,); n.turn([(.0075,-.006),(.0085,0),(.0075,.006)],(m*.045,1.634,-.056),(1,0,0),'black',10)
    for x,z,r in((-.014,.050,.0050),(.004,.054,.0060),(.020,.050,.0045)): n.cable([(x*1.2,1.650,z-.006),(x*1.5,1.605,z+.018),(x*1.3,1.545,z+.022),(x*1.1,1.480,z+.022)],r,ends=False)
    return [h.out(),n.out()]
JF=dict(f0a=(.211,.723,.004),f1a=(.218,.72,.022),f2a=(.223,.722,.042),f3a=(.226,.729,.061),f0b=(.207,.685,.003),f1b=(.214,.681,.023),f2b=(.219,.684,.045),f3b=(.223,.69,.064),ta=(.216,.788,.006),tb=(.21,.77,-.019))
def hands():
    out=[]; two=lambda n:[(n+'_R',np.eye(4)),(n+'_L',FLIP)]; h=Build('biped/hand',place=two('hand')); c=np.array([.2235,.788,.031])
    prof=np.array([(-.041,.058),(-.030,.066),(.022,.066),(.034,.055),(.039,-.040),(.034,-.052),(-.036,-.052),(-.043,-.040)]); R=axis([0,0,1],.05)@axis([0,1,0],-np.pi/2+.10)                           # palm: a cast block, cover plate with screws, pad inside
    h.add(plate(prof[:,::1],.020,b=.0035),'anod',c,R); q=prof*[.84,.80]+[0,.002]; h.add(plate(q,.005,b=.0014),'shell2',c+R@np.array([0,0,-.0118])*1.,R); h.add(plate(prof*[.74,.62]+[0,-.004],.004,b=.0014),'rubber',c+R@np.array([0,0,.0115]),R)
    out_=np.sign((R@np.array([0,0,1.]))[0]); 
    for x,y in((-.026,.040),(.024,.040),(.026,-.030),(-.026,-.030)): h.screw(c+R@np.array([x,y,-.0142]),R@np.array([0,0,-1.]),.0026)
    h.turn([(.026,0),(.026,.010),(.0235,.013),(.0235,.030),(.021,.034),(0,.034)],(.2655,.8705,.0195),(-.11,-1,.05),'anod',20); h.turn([(.0285,0),(.0285,.006),(.026,.008)],(.2650,.8650,.0195),(-.11,-1,.05),'alu',20)
    for k in range(4): a=np.array(JF[f'f{k}a']); h.cyl(a+[0,.001,-.0082],a+[0,.001,.0082],.0088,'black',.0012,12); h.box((.013,.020,.012),a+[.001,.013,0],'anod',.002)
    h.cable([(.2520,.862,.040),(.2440,.835,.055),(.2370,.812,.048)],.0028,ends=False); out.append(h.out())
    def link(n,a,b,w,t,tip): # one finger piece from joint a to b: two side plates, a drive, a rubber pad towards the palm
        g=Build('biped/'+n,place=two(n)); a=np.array(a); b=np.array(b); d=b-a; l=np.linalg.norm(d); d/=l; z=np.array([0,0,1.]) if n[0]=='f' else np.array([.95,.1,.3]); z=z-d*(z@d); z/=np.linalg.norm(z); x=np.cross(d,z); R=np.stack([x,d,z],1)
        if np.linalg.det(R)<0: R[:,0]*=-1
        g.T=M(R,a); s=-1 if (R@np.array([1.,0,0]))[0]>0 else 1                                                            # s*x = towards the palm
        if tip:
            g.add(loft([np.c_[flat(t*q,w*q,.0035*q,1)[:,0]+s*o,np.full(8,y),flat(t*q,w*q,.0035*q,1)[:,1]] for y,q,o in((-.004,.92,0),(l*.35,1.,0),(l*.72,.92,.0012),(l*.95,.70,.003),(l*1.03,.40,.0042))]),'rubber'); g.box((t*.55,l*.52,w*.86),(-s*t*.30,l*.34,0),'anod',.002)
        else:
            g.box((t*.80,l*.92,w*.60),(0,l*.48,0),'anod',.002); g.box((t*.45,l*.70,w*.84),(s*t*.34,l*.50,0),'rubber',.002); g.cyl((0,l,-w*.52),(0,l,w*.52),t*.52,'black',.001,10); g.screw((0,l,w*.52),(0,0,1),.0022); g.screw((0,l,-w*.52),(0,0,-1),.0022)
        return g.out()
    for k in range(4): a,b=JF[f'f{k}a'],JF[f'f{k}b']; e=np.array(b)+(np.array(b)-np.array(a))*1.02+[-.004,-.006,0]; w=.0165 if k<3 else .0145; out+=[link(f'f{k}a',a,b,w,.0160,False),link(f'f{k}b',b,e,w*.94,.0145,True)]
    a,b=JF['ta'],JF['tb']; e=np.array(b)+[-.010,-.036,-.018]; out+=[link('ta',a,b,.019,.018,False),link('tb',b,e,.0175,.0155,True)]; return out
def chest():
    out=[]; c=Build('biped/gear','chest')
    # battery bay with rails, radio, plate with the stop button, aerial foot
    c.box((.150,.022,.050),(-.030,1.2540,.1500),'frame',.003); c.box((.150,.018,.046),(-.030,1.4620,.1450),'frame',.003)
    for x in(-.103,.043): c.box((.010,.200,.030),(x,1.3560,.1520),'alu',.002)
    c.box((.064,.080,.030),(.118,1.3830,.1560),'nylon',.005); [c.box((.052,.0030,.0060),(.118,1.355+q*.0095,.1720),'black',.0008) for q in range(5)]; c.plug((.103,1.4230,.156),(0,1,0),.0055,.016)
    c.box((.060,.050,.050),(.118,1.2680,.1700),'frame',.004); c.box((.046,.038,.030),(.118,1.2680,.2060),'vest',.003); c.turn([(0,0),(.0105,0),(.0105,.008),(.0175,.010),(.0185,.014),(.0155,.019),(0,.0205)],(.118,1.2680,.2210),(0,0,1),'button',20)
    c.box((.032,.040,.040),(.150,1.4680,.1950),'frame',.004); c.cyl((.132,1.485,.2150),(.168,1.485,.2150),.0095,'anod',.0015,14)
    c.cable([(.103,1.440,.156),(.100,1.475,.150),(.075,1.492,.110),(.030,1.480,.070),(.014,1.472,.055)],.0042); c.cable([(.118,1.340,.165),(.112,1.315,.185),(.118,1.297,.180)],.0038,ends=False); c.cable([(.150,1.450,.205),(.136,1.425,.195),(.128,1.415,.178)],.0030,ends=False)
    c.cable([(-.105,1.270,.140),(-.150,1.215,.110),(-.120,1.170,.090),(-.060,1.150,.085)],.0055,ends=False); c.cable([(.080,1.250,.155),(.110,1.205,.120),(.085,1.165,.092),(.045,1.150,.085)],.0045,ends=False)
    # neck guard: a ring of folded sheet that stands around the bellows, open at the back for the loom
    nk=Body([(1.4900,.0900,.0860,-.008,2.5),(1.5200,.0840,.0800,-.010,2.5),(1.5620,.0760,.0730,-.013,2.5)]); c.add(nk.panel(-140,140,1.4960,1.5580,.0040,18,3,cut=.12),'shell'); c.screws([nk.p(np.radians(t),1.5080,.0045) for t in(-120,-60,60,120)],(0,0,-1),.0028)
    # lamp: windows in the guard, one to every side; as big as a thumb, so that the colour still reads at 20 m
    for t0 in(-104,-32,32,104): c.add(nk.panel(t0-16,t0+16,1.5270,1.5440,.0030,5,1,.0040,.0008),'lamp'); c.add(nk.panel(t0-19,t0+19,1.5240,1.5470,.0018,5,1,.0040,.0008),'black')
    for m in(1,-1): c.box((.034,.0170,.0050),(m*.066,1.4640,.2230),'lamp',.0015) if m<0 else None
    # shoulder lamps (white light) beside the neck
    for m in(1,-1): c.box((.036,.026,.030),(m*.098,1.4950,-.075),'anod',.004); c.turn([(.0105,-.002),(.0105,.004),(.0088,.0052),(.0082,.001)],(m*.098,1.4950,-.0905),(0,0,-1),'black',14); c.turn([(.0083,.0004),(0,.0016)],(m*.098,1.4950,-.0905),(0,0,-1),'glow',14)
    out.append(c.out())
    P=chamfer(.236,.232,.052); P[:4,1]+=.0; a=Build('biped/plate','chest',group=1); a.T=M(euler(5.5,180,0),(0,1.3420,-.1660))                                                       # bolt-on armour: one pressed plate on rubber stand-offs
    P=np.array([(.070,.112),(-.070,.112),(-.116,.066),(-.110,-.060),(-.074,-.118),(.074,-.118),(.110,-.060),(.116,.066)]); v,f=plate(P,.0085,[slot(.060,.009,(0,.084)),slot(.044,.010,(-.060,-.030)),slot(.044,.010,(.060,-.030))],.0022); a.add((v,f),'paintsteel')
    for x,y in((-.088,.070),(.088,.070),(.080,-.074),(-.080,-.074)): z=0; a.screw((x,y,z+.0042),(0,0,1),.0070,'steel',.0050); a.cyl((x,y,z-.0260),(x,y,z-.0040),.0085,'rubber',.001,10)
    out.append(a.out())
    g=Build('biped/guards',place=[('shin_R',np.eye(4)),('shin_L',FLIP)],group=2); sh=Body([(.150,.0420,.0500,.020,2.6),(.250,.0500,.0600,.028,2.8),(.360,.0560,.0640,.038,2.8),(.440,.0520,.0600,.046,2.6)]); sh2=lambda w:(w[0]+[.110,0,0],w[1]); g.add(sh2(sh.panel(-66,66,.158,.432,.0045,8,6,.006,cut=.35)),'shell'); g.screws([(.110+s*.034,y,-.012 if y>.3 else -.018) for s in(1,-1) for y in(.19,.40)],(0,0,-1),.0032)
    out.append(g.out())
    k=Build('biped/knee',place=[('thigh_R',np.eye(4)),('thigh_L',FLIP)],group=2); th=Body([(.580,.0800,.0820,.045,2.6),(.700,.0900,.0880,.036,2.8),(.820,.0860,.0840,.030,2.6)]); k.add(sh2(th.panel(-58,58,.590,.812,.0045,8,6,.004,cut=.35)),'shell'); out.append(k.out())
    b=Build('biped/pack','pack')                                                                                              # the battery: a cast case with ribs, latches, handle, charge lamp; 11 kg of it pulls the back down
    b.box((.128,.186,.066),(-.030,1.3580,.1960),'battery',.007,seg=2); [b.box((.110,.0065,.0060),(-.030,1.286+q*.0170,.2300),'battery',.0014) for q in range(5)]; b.box((.104,.040,.0040),(-.030,1.4180,.2295),'nylon',.0012)
    for x in(-.098,.038): b.box((.0080,.052,.026),(x,1.3700,.1980),'alu',.0016); b.box((.0070,.018,.034),(x,1.3420,.2050),'steel',.0012)
    b.web([(-.074,1.4500,.2000),(-.070,1.4730,.2040),(-.030,1.4800,.2060),(.010,1.4730,.2040),(.014,1.4500,.2000)],.020,.0060,'rubber',3,(0,0,1)); b.box((.030,.0060,.0040),(.004,1.4395,.2295),'glow',.001); b.plug((-.060,1.2650,.205),(0,-1,0),.0085,.022); b.cable([(-.060,1.247,.205),(-.066,1.225,.196),(-.080,1.232,.165)],.0050,ends=False); out.append(b.out())
    r=Build('biped/relay','chest',group=3); r.box((.112,.050,.070),(-.030,1.5080,.1820),'nylon',.006); r.louvres((-.030,1.5080,.2180),(0,0,0),.080,.030,4); r.turn([(.017,0),(.017,.030),(.014,.036),(0,.037)],(-.066,1.5330,.182),(0,1,0),'ceramic',16); r.cable([(.020,1.515,.170),(.045,1.525,.140),(.040,1.500,.095),(.020,1.480,.060)],.0040); out.append(r.out())      # one in three carries a relay
    s=Build('biped/thermal','head',group=4); s.box((.038,.034,.062),(.0900,1.7560,-.052),'anod',.004); s.box((.020,.010,.040),(.0760,1.7440,-.040),'steel',.001); s.eye((.0900,1.7565,-.0840),(0,0,-1),.0105,'copper',depth=.004); s.box((.041,.0030,.034),(.0900,1.7750,-.078),'shell2',.0008); s.cable([(.090,1.756,-.020),(.092,1.748,.020),(.080,1.715,.056),(.048,1.690,.080)],.0030); out.append(s.out())
    n=Build('biped/inside','chest',group=12)                                                                                    # behind the plate once it is gone: board, sink, fan, looms
    n.box((.150,.150,.004),(0,1.3300,-.1400),'plug',.0006); n.box((.058,.058,.012),(-.030,1.3560,-.1470),'alu',.0010); [n.box((.0022,.056,.014),(-.055+q*.0072,1.3560,-.1580),'alu',.0004) for q in range(8)]
    r_=np.random.default_rng(5); [n.box((r_.uniform(.008,.022),r_.uniform(.006,.018),.007),(r_.uniform(.012,.066),r_.uniform(1.268,1.392),-.1455),['black','anod','copper','steel'][q%4],.0005) for q in range(11)]
    [n.cable([(x,1.275,-.144),(x+dx,1.255,-.172),(x+dx*2,1.270+dy,-.186)],.0024,m,5,3,False) for x,dx,dy,m in((-.055,-.010,-.03,'red_wire'),(-.035,.012,-.045,'cable'),(-.015,.004,-.02,'yellow_wire'),(.020,-.012,-.05,'cable'),(.045,.010,-.035,'red_wire'))]
    n.box((.120,.012,.020),(0,1.4120,-.1450),'frame',.002); n.box((.120,.012,.020),(0,1.2520,-.1450),'frame',.002); out.append(n.out())
    out.append(aerial('biped/whip',(.150,1.485,.215),.660,.150,.105)); return out
for k in('red_wire','yellow_wire'): MAT.setdefault(k,max(MAT.values())+1)
def pieces(): return limbs()+head()+hands()+chest()
