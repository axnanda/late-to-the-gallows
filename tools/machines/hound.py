# The four-legged scout. Hull, face plates, cage, handle, legs: ANYmal C (BSD-3), thinned from the maker's parts, badge and remote left out.
# Ours: sensor turret instead of a head, feet, knee and hip caps with screws, looms on the legs, load rails, battery, radio bay with an open inside, lamps, bumpers, folding aerial.
from cadin import *
LEGS=[('FR',1,1),('FL',-1,1),('HR',1,-1),('HL',-1,-1)]
def R4(n): return [(n+'_'+l,M(np.diag([float(sx),1,float(sz)]))) for l,sx,sz in LEGS]
def parts():
    g,tree,files=mjcf('anybotics_anymal_c','anymal_c.xml'); Z=M(ZUP); T=M(np.diag([-1.,1,-1])); o=[]
    for q in g:
        if q['mesh'] not in files or not os.path.exists(files[q['mesh']][0]) or q['body'][:2] in('LF','RH','LH'): continue
        fn,sc=files[q['mesh']]; v,f=read(fn); m=T@Z@q['m']; o.append((q['body'],q['mesh'],(v*np.array(sc))@m[:3,:3].T+m[:3,3],f))
    return o
def limbs():
    out=[]; P=parts(); get=lambda b,*n:join([(v,f) for bb,k,v,f in P if bb==b and k in n]); B=[('body',np.eye(4))]
    def add(n,bone,vf,m,tris,err=.0011,small=.006): out.append(cadpiece('hound/'+n,*vf,MAT[m] if isinstance(m,str) else m,bone,tris,err,small))
    add('top',B,get('base','top_shell'),'shell',2000,.0008); add('under',B,get('base','bottom_shell'),'shell2',1200,.0011); add('face',B,get('base','face'),'anod',1500,.0012); add('hatch',B,get('base','hatch'),'shell2',46); add('belly',B,get('base','base_5'),'frame',160,.002)
    add('cage',B,get('base','lidar_cage'),'steel',420,.0007); add('lidar',B,get('base','lidar'),'black',200,.0007); add('handle',B,get('base','handle'),'rubber',120)
    add('hip',R4('hip'),get('RF_HIP','hip_r','drive'),'anod',300,.0009); add('thigh',R4('thigh'),get('RF_THIGH','thigh'),'shell',720,.0009); add('knee',R4('thigh'),get('RF_THIGH','drive'),'anod',150,.0009)
    add('shank',R4('shank'),get('RF_SHANK','shank_r'),'shell2',480,.0010); add('foot',R4('shank'),get('RF_SHANK','foot'),lambda c,n,lv,lf:np.where(c[:,1]<.062,MAT['rubber'],MAT['alu']).astype(np.uint8),230,.0009); return out
def own():
    out=[]; b=Build('hound/gear','body')
    for m in(1,-1): # load rails with holes on four feet, side lamps, flank handles
        x=m*.0960; b.pl(flat(.500,.026,.006,2),.0050,(x,.7640,.020),(0,90,0),'alu',[slot(.030,.0085,(u,0),2) for u in(-.205,-.135,-.065,.065,.135,.205)],.0010)
        for z in(-.195,.215): b.box((.016,.040,.026),(m*.0900,.7440,z),'anod',.003); b.screw((m*.0988,.7640,z+.012),(m,0,0),.0046)
        b.box((.0060,.0200,.0900),(m*.1585,.6980,-.030),'black',.0025,(0,0,m*-12)); b.box((.0060,.0130,.0800),(m*.1605,.6985,-.030),'lamp',.0018,(0,0,m*-12))
        b.tube([(m*.150,.6500,-.120),(m*.176,.6480,-.105),(m*.180,.6480,.0),(m*.176,.6480,.105),(m*.150,.6500,.120)],.0062,'steel',6,2)
        for z in(-.520,.520): # bumpers: bent tube in front of the face, clamps
            s=np.sign(z); b.cyl((m*.1080,.5600,z-.012*s),(m*.1080,.5600,z+.030*s),.0085,'anod',.002,10); b.turn([(.0128,-.004),(.0132,.0045),(.0112,.0060),(.0104,.0015)],(m*.1080,.6440,z+.004*s),(0,0,s),'black',14); b.turn([(.0106,.0008),(.0060,.0022),(0,.0026)],(m*.1080,.6440,z+.004*s),(0,0,s),'glow' if z<0 else 'lamp',12)
    for z in(-1,1): b.tube([(-.128,.5900,.520*z),(-.124,.5620,.547*z),(-.095,.5520,.556*z),(.095,.5520,.556*z),(.124,.5620,.547*z),(.128,.5900,.520*z)],.0085,'rubber',7,2)
    b.box((.150,.006,.300),(0,.5130,0),'steel',.002); b.screws([(m*.062,.5095,z) for m in(1,-1) for z in(-.13,.13)],(0,-1,0),.0055)
    for z in(-.105,.060,.215): b.box((.190,.0065,.022),(0,.7520,z),'alu',.0015)                                                               # cross bars
    # radio and stop button at the back, looms
    b.box((.062,.034,.052),(.056,.8060,-.060),'nylon',.004); b.box((.072,.018,.062),(.056,.7800,-.060),'frame',.003); b.plug((.036,.8060,-.034),(0,0,1),.0050,.016); b.cable([(.036,.8060,-.018),(.032,.800,.004),(.012,.775,.012),(.004,.752,.000)],.0036,ends=False)
    b.cyl((.052,.8230,-.060),(.052,.8300,-.060),.0110,'anod',.0015,12); b.box((.032,.022,.030),(-.064,.7700,.248),'vest',.003); b.turn([(.0085,0),(.0085,.004),(.0140,.006),(.0148,.010),(.0120,.0145),(0,.0155)],(-.064,.7810,.248),(0,1,0),'button',14)
    b.cable([(-.030,.7480,-.255),(-.036,.7400,-.330),(-.030,.7220,-.392),(-.018,.700,-.425)],.0050,ends=False); b.cable([(-.052,.7460,.170),(-.050,.7560,.215),(-.034,.7440,.262),(-.026,.7300,.300)],.0042,ends=False); b.cable([(.066,.7480,.230),(.090,.7260,.262),(.100,.6980,.290)],.0045,ends=False)
    b.box((.110,.0340,.150),(0,.7560,-.180),'frame',.0030); out.append(b.out())
    c=Build('hound/cover','body',group=1); c.box((.122,.0340,.158),(0,.7860,-.180),'paintsteel',.0060,seg=2); c.screws([(m*.050,.8030,-.180+s*.068) for m in(1,-1) for s in(1,-1)],(0,1,0),.0042); [c.box((.0040,.0036,.070),(-.032+q*.016,.8035,-.180),'black',.0008) for q in range(5)]; c.box((.026,.0050,.018),(0,.7800,-.2610),'steel',.001); out.append(c.out())
    n=Build('hound/inside','body',group=12); n.box((.098,.0040,.138),(0,.7750,-.180),'plug',.0006); [n.box((.0024,.0190,.052),(-.040+q*.0068,.7860,-.205),'alu',.0004) for q in range(7)]; r=np.random.default_rng(3)
    [n.box((r.uniform(.008,.024),.0100,r.uniform(.008,.022)),(r.uniform(-.036,.040),.7810,r.uniform(-.165,-.122)),['black','anod','copper','steel'][q%4],.0005) for q in range(9)]
    [n.cable([(x,.779,-.170),(x+.010,.805,-.178+dz),(x+.026,.812,-.205+dz),(x+.046,.790+dy,-.215)],.0022,m,5,3,False) for x,dz,dy,m in((.004,0,0,'red_wire'),(.010,.022,-.02,'yellow_wire'),(-.006,.03,-.03,'cable'),(.016,-.02,-.04,'red_wire'))]; out.append(n.out())
    k=Build('hound/pack','pack'); k.box((.142,.074,.170),(0,.8080,.1150),'battery',.008,seg=2); [k.box((.0050,.050,.0100),(m*.0710,.8080,.060+q*.022),'battery',.0012) for m in(1,-1) for q in range(6)]; k.box((.100,.0040,.060),(0,.8455,.0800),'nylon',.0012); k.box((.028,.0050,.0040),(.040,.8290,.2010),'glow',.001)
    k.web([(-.034,.8440,.150),(-.030,.8600,.150),(0,.8660,.150),(.030,.8600,.150),(.034,.8440,.150)],.022,.0065,'rubber',3,(0,0,1)); k.plug((-.045,.8050,.2005),(0,0,1),.0090,.022); k.cable([(-.045,.8050,.220),(-.050,.7980,.240),(-.060,.7740,.242),(-.058,.7560,.225)],.0055,ends=False)
    for m in(1,-1): k.box((.0070,.030,.026),(m*.0735,.7850,.115),'steel',.0012); k.box((.0040,.012,.018),(m*.0780,.7960,.115),'alu',.001)
    out.append(k.out())
    # sensor turret: fork on a turntable, closed block with one large and two small windows
    f=Build('hound/neck','neck'); f.turn([(.0480,.000),(.0480,.012),(.0440,.016),(.0400,.030),(0,.030)],(0,.6660,-.4640),(0,1,-.05),'anod',20); f.box((.070,.050,.052),(0,.6720,-.4560),'frame',.006)
    F=np.array([(-.026,-.052),(.026,-.052),(.024,.020),(.019,.044),(.008,.056),(-.008,.056),(-.019,.044),(-.024,.020)])
    for m in(1,-1): f.pl(F,.0100,(m*.0640,.7440,-.4800),(-8,90,0),'shell2',b=.0020); f.turn([(.0200,-.001),(.0200,.0040),(.0175,.0060),(.0080,.0060),(.0070,.0030),(0,.0030)],(m*.0690,.7680,-.4830),(m,0,0),'anod',16); f.screws([(m*.0695,.7110,-.4720+s*.013) for s in(1,-1)],(m,0,0),.0036)
    f.box((.136,.0140,.050),(0,.6970,-.4700),'shell2',.003); f.cable([(.022,.6980,-.436),(.030,.7300,-.424),(.024,.7600,-.432),(.014,.7760,-.446)],.0046,ends=False); f.cable([(-.018,.6980,-.436),(-.026,.7260,-.420),(-.020,.7560,-.430),(-.010,.7700,-.446)],.0036,ends=False); out.append(f.out())
    h=Build('hound/head','head'); S=lambda z,w,y0,y1,c=.012:np.array([(w-c,y1),(-w+c,y1),(-w,y1-c),(-w,y0+c),(-w+c,y0),(w-c,y0),(w,y0+c),(w,y1-c)]); H=[(-.4400,.0440,.7360,.8000),(-.4480,.0520,.7300,.8060),(-.5700,.0550,.7280,.8120),(-.5760,.0520,.7310,.8090)]
    h.add(loft([np.c_[S(*q)[:,0],S(*q)[:,1],np.full(8,q[0])] for q in H]),'shell'); h.box((.096,.070,.010),(0,.7700,-.5790),'black',.004); h.box((.050,.006,.052),(0,.8150,-.540),'anod',.002)
    h.pl(chamfer(.120,.050,.012),.0026,(0,.8165,-.5550),(-86,0,0),'shell2',b=.0008)                                                             # rain hood
    h.eye((-.0230,.7800,-.5830),(0,0,-1),.0145,depth=.004,hood=.006); h.eye((.0260,.7860,-.5830),(0,0,-1),.0092,'copper',depth=.004,hood=.005); h.eye((.0270,.7580,-.5830),(0,0,-1),.0068,depth=.004,hood=.003)
    h.turn([(.0085,-.001),(.0085,.003),(.0070,.0036),(.0064,.0008)],(-.0260,.7500,-.5840),(0,0,-1),'black',12); h.turn([(.0066,.0006),(0,.0020)],(-.0260,.7500,-.5840),(0,0,-1),'glow',12)
    for m in(1,-1): h.box((.0050,.0130,.066),(m*.0545,.7980,-.5200),'lamp',.0018,(0,0,m*18)); h.screws([(m*.0350,.8105,-.4640)],(0,1,0),.0030); [h.box((.0030,.028,.0040),(m*.0545,.7600,-.500-q*.0095),'black',.0008) for q in range(5)]
    h.box((.052,.0120,.0050),(0,.7920,-.4385),'lamp',.0015); h.plug((.012,.7700,-.441),(0,0,1),.0050,.012); out.append(h.out())
    # legs: caps with screws, hose along the thigh, clips, knee pad, foot collar; mud sits in all of it
    d=Build('hound/legkit','thigh',R4('thigh')); d.turn([(.0400,-.004),(.0400,.003),(.0370,.0055),(.0250,.0055),(.0230,.0025),(0,.0025)],(.2535,.6200,-.3598),(1,0,0),'anod',14); d.screws([(.2585,.620+.0305*np.sin(a),-.3598+.0305*np.cos(a)) for a in np.arange(4)*np.pi/2+.6],(1,0,0),.0032)
    d.cable([(.150,.5950,-.318),(.151,.5450,-.302),(.156,.4700,-.302),(.165,.4000,-.314),(.176,.3620,-.332)],.0058,ends=False,n=5,sm=2); d.cable([(.150,.5950,-.334),(.146,.5400,-.318),(.150,.4700,-.316),(.160,.4050,-.326)],.0040,ends=False,n=5,sm=2)
    for y,z in((.520,-.309),(.430,-.312)): d.box((.020,.0100,.024),(.1570,y,z),'nylon',.002)
    d.turn([(.0330,0),(.0330,.0050),(.0300,.0075),(0,.0075)],(.1510,.3350,-.3598),(-1,0,0),'anod',12); d.screws([(.1430,.335+.0235*np.sin(a),-.3598+.0235*np.cos(a)) for a in np.arange(3)*2*np.pi/3],(-1,0,0),.0030); out.append(d.out())
    s=Build('hound/shankkit','shank',R4('shank')); s.turn([(.0330,-.003),(.0330,.004),(.0300,.0065),(.0160,.0065),(.0145,.0035),(0,.0035)],(.3190,.3350,-.3598),(1,0,0),'shell2',14); s.screws([(.3250,.335+.0240*np.sin(a),-.3598+.0240*np.cos(a)) for a in np.arange(4)*np.pi/2+.3],(1,0,0),.0030)
    s.turn([(.0240,0),(.0275,.004),(.0275,.012),(.0240,.018),(.0240,.030),(.0275,.036),(.0275,.044),(.0225,.050)],(.2950,.0420,-.4590),(-.03,1,-.02),'rubber',10); s.cable([(.2760,.3180,-.392),(.2700,.2850,-.418),(.2720,.2300,-.446),(.2790,.1700,-.455)],.0036,ends=False,n=5,sm=2); out.append(s.out())
    out.append(aerial('hound/whip',(.052,.8300,-.060),.520,.135,.095)); return out
def pieces(): return limbs()+own()
