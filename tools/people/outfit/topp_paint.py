# paints one strip of a top; run by topp.py with its names
KIND=dict(wool='wool',canvas='canvas',shell='shell',flannel='flannel',cold='quilt')[name]; TH=dict(wool=S(58,58,48),canvas=S(150,132,96),shell=S(58,62,56),flannel=S(70,44,36),cold=S(66,64,52))[name]
col,h,r=fabric(KIND,uv,p); th=np.zeros(sh.shape,np.float32); shade=np.zeros(sh.shape,np.float32); a_=lambda v:v/np.linalg.norm(v)
def line(m,d,al,**k):
    global h,th,shade
    q,t,s=seam_line(d,al,p,**k); h=h+q*m+pucker(d,al,LC(),p)*m; th=np.maximum(th,t*m); shade=np.maximum(shade,s*m)
# ---- sleeves: seam underneath, armhole, cuff, elbow
arm={}
for s,g in(('R',1),('L',-1)):
    S0,E,H=(b[s+k] for k in('_UpperArm','_Forearm','_Hand')); m=sh&(sm*g>.5); d=a_(H-E); u=a_(E-S0); t2=(pb-H)@-d; t1=np.linalg.norm(H-E)+(pb-E)@-u; t=np.where((pb-E)@d>0,t2,t1); c=np.where(((pb-E)@d>0)[...,None],H-t2[...,None]*d,S0+((pb-S0)@u)[...,None]*u); ax=np.where(((pb-E)@d>0)[...,None],d,u); e1=np.array([0,1.,0])-ax*ax[...,1:2]; e1/=np.linalg.norm(e1,axis=-1,keepdims=True); e2=np.cross(ax,e1); e2*=np.sign(e2[...,2:3]); q=pb-c; ang=np.arctan2((q*e1).sum(-1),-(q*e2).sum(-1)); rad=np.linalg.norm(q,axis=-1); arm[s]=(m,t,ang,rad)
    line(m,np.abs(ang)*rad,t); 
    ed=CF['cuff']; t0=(t-(-0.0)); end=ENDS[s]; te=t-end
    if ed: 
        k=m*(1-hemf); h=h+.9*mm*smoothstep(ed+.6*mm,ed-.6*mm,te)*k; a1,b1=stitch(np.abs(te-ed+2*mm),ang*rad,0,3*mm,2.1*mm,.28*mm); th=np.maximum(th,a1*k); h=h+b1*k; a1,b1=stitch(np.abs(te-3.2*mm),ang*rad,0,3*mm,2.1*mm,.28*mm); th=np.maximum(th,a1*k); h=h+b1*k; shade=np.maximum(shade,k*np.exp(-((te-ed)/(1.6*mm))**2)); vent=np.abs(ang+2.55)*rad; h=h-k*1.0*mm*np.exp(-(vent/(.7*mm))**2)*smoothstep(ed+.045,ed+.040,te); shade=np.maximum(shade,k*np.exp(-(vent/(1.1*mm))**2)*smoothstep(ed+.045,ed+.040,te))
        # gathers where the sleeve is set into the cuff
        h=h+k*.9*mm*np.exp(-(np.maximum(te-ed,0)/.022)**2)*(te>ed)*noise(np.stack([ang*rad*95,te*12,0*te],-1),1,2,31)
    else: k=m*(1-hemf); a1,b1=stitch(np.abs(te-CF['hemst']),ang*rad,0,3.6*mm,2.5*mm,.34*mm); th=np.maximum(th,a1*k); h=h+b1*k-.3*mm*k*np.exp(-((te-CF['hemst'])/(1.5*mm))**2)
    if name in('canvas','shell'): # elbow patch
        L2=np.linalg.norm(H-E); sd=sdbox((ang+1.75)*rad+.058,t-L2+.085,.116,.185,.030); k=smoothstep(.4*mm,-.4*mm,sd)*m; h=h+.9*mm*k; [ (globals().__setitem__('th',np.maximum(th,a*k)),globals().__setitem__('h',h+c_*k)) for a,c_ in [stitch(-sd,t+ang*rad,o_,3*mm,2.1*mm,.28*mm) for o_ in((2.5*mm,5.5*mm) if name=='canvas' else (2.2*mm,))] ]; shade=np.maximum(shade,np.exp(-(sd/(1.2*mm))**2)*m); col=mix(col,col*(np.array([.86,.84,.82]) if name=='canvas' else np.array([.62,.63,.64])),k); r=np.where(k>.5,r-.04 if name=='shell' else r,r)
    al=GV_=None
# ---- body: side seams, armholes, shoulders, back yoke, hem
T_=pickle.load(open(f'{W}/top_{name}.pkl','rb'))[2]; bod=sh&(np.abs(sm)<.5); st_=lambda ids: b0[np.array(ids)]; tt=T_['T']; rows,Rt=T_['rows'],T_['Rt']; import garb; NT=garb.NT
for c in(0,NT//2): d,al=polydist(pb,st_([tt[r_,c] for r_ in range(rows+1)])); line(bod,d,al)
for s in 'RL':
    lp=T_['sleeves'][s][0]; d,al=polydist(pb,st_(list(lp)+[lp[0]])); line(sh,d,al,wid=3.0*mm,amp=.8*mm); d,al=polydist(pb,st_(T_['sleeves'][s][0][:1])) if 0 else (d,al)
for sgn in(1,-1): ids=[tt[Rt,c] for c in range(NT) if (Rt,c) in tt and b0[tt[Rt,c],0]*sgn>.05 and sum(1 for v in tt.values() if v==tt[Rt,c])>1]; ids=sorted(set(ids),key=lambda i:abs(b0[i,0])); d,al=polydist(pb,st_(ids)); line(bod,d,al)
zz=pb[...,2]; back=bod*(pb[...,1]<0); ey=np.abs(zz-(1.385+.02*np.cos(pb[...,0]*9))); line(back>0,ey,pb[...,0])
z0=b0[T_['hem'],2].min(); k=bod*(1-hemf); hd=zz-z0-CF['hemst']; a1,b1=stitch(np.abs(hd),pb[...,0]+pb[...,1],0,3.2*mm,2.2*mm,.30*mm); th=np.maximum(th,a1*k); h=h+b1*k; shade=np.maximum(shade,.7*k*np.exp(-(hd/(1.4*mm))**2))
if name=='canvas': # drawcord channel at the waist
    for o_ in(-.012,.012): a1,b1=stitch(np.abs(zz-.985-o_),pb[...,0]+pb[...,1],0,3.2*mm,2.2*mm,.30*mm); th=np.maximum(th,a1*k); h=h+b1*k
if name=='shell': # panels: seams curving down the front and over the shoulder in a darker cloth
    yk=smoothstep(-.6*mm,.6*mm,zz-(1.355+.06*np.abs(pb[...,0])))*bod; col=mix(col,col*.72,yk); line(bod&(pb[...,1]>0),np.abs(zz-(1.355+.06*np.abs(pb[...,0]))),pb[...,0])
# ---- parts sewn on
part=PART; tag={q['tag']:i for i,q in enumerate(P.parts)}; U,Vv=uv[...,0],uv[...,1]
def over(m,kind,seed,**k):
    global col,h,r
    c,hh,rr=fabric(kind,uv if k.get('uv') is None else k['uv'],p,seed); m=m.astype(bool); col=np.where(m[...,None],c*k.get('tint',1.),col); h=np.where(m,hh,h); r=np.where(m,rr,r)
def edge(m,sd,offs=(2.2*mm,),pitch=3*mm):
    global th,h,shade
    for o_ in offs: a1,b1=stitch(-sd,U+Vv,o_,pitch,pitch*.7,.28*mm); th=np.maximum(th,a1*m); h=h+b1*m
    shade=np.maximum(shade,.8*m*np.exp(-(sd/(1.3*mm))**2))
m=part==tag['collar']; 
if name=='canvas': over(m,'cord',2,uv=np.stack([Vv,U],-1))
elif name=='shell': over(m,'shell',2)
else: over(m,KIND,2)
lu=P.parts[tag['collar']]['uv'].reshape(-1,2); cu0=lu[:,0].min(); mx=np.percentile(lu[:,1],99)
if name=='shell':
    m=part==tag['strip']; over(m,'nylon',3,tint=.62); w_=CF['plk']; x_=np.abs(U-w_/2); tz=(Vv/(2.2*mm))%1; k=m*(x_<3.2*mm); h=np.where(k,1.0*mm+.5*mm*np.abs(tz-.5)*2*np.sign(U-w_/2),h); col=np.where((k>0)[...,None],S(40,41,40)*(.7+.6*np.abs(tz-.5)[...,None]*2),col); r=np.where(k>0,.5,r); a1,b1=stitch(np.abs(x_-9*mm),Vv,0,3*mm,2.1*mm,.28*mm); th=np.maximum(th,a1*m)
    for t_ in('hz0','hz1'): m=part==tag[t_]; over(m,'nylon',3,tint=.55); x_=np.abs(U-.0065); tz=(Vv/(2.0*mm))%1; k=m*(x_<2.4*mm); h=np.where(k,.6*mm*np.abs(tz-.5)*2*np.sign(U-.0065),h); r=np.where(k>0,.5,r)
    m=part==tag['spk']; over(m,'shell',5); edge(m,sdbox(U,Vv,.075,.095,.008)); k=m*(np.abs(Vv-.080)<2.2*mm); h=h-k*.7*mm; col=np.where((k>0)[...,None],S(34,35,34),col)
    for s in 'RL': m=part==tag['tab'+s]; over(m,'shell',6,tint=.6); edge(m,sdbox(U,Vv,.085,.030,.006))
    m=part==tag['pull']; over(m,'plastic',7)
else:
    m=part==tag['strip']; over(m,KIND,1); hg=(Z['z1']-Z['z0'])*1.02; edge(m,sdbox(U,Vv,CF['plk'],hg,.004),(2.6*mm,) if name!='flannel' else (4.5*mm,))
    if CF['nb']:
        for z in np.linspace(Z['z1']-.028,Z['z0']+.16*(CF['btn']>.007)+.06,CF['nb']): zz_=z-(Z['z0']-.01)+.0; k=m*np.exp(-((U-CF['plk']/2)/(.7*mm))**2)*(np.abs(Vv-zz_)<CF['btn']*1.35); h=h-k*.4*mm; th=np.maximum(th,k*.7)
    for i,(x,z,wd,ht,fh,bg) in enumerate(Z['PK']): m=part==tag[f'pocket{i}']; over(m,KIND,3+i); edge(m,sdbox(U,Vv,wd,ht,.012),(2.4*mm,) if name=='flannel' else (2.4*mm,6.5*mm)); m=part==tag[f'flap{i}']; over(m,KIND,8+i); edge(m,sdbox(U,Vv,wd+.006,fh,.006))
    if name=='wool': 
        for s in 'RL': m=part==tag['tab'+s]; over(m,KIND,14); edge(m,sdbox(U,Vv,.070,.034,.012))
bt=np.isin(part,[i for t_,i in tag.items() if t_ in('button',) or t_[:2] in('pb','cb')]); over(bt,'horn' if name not in('flannel','cold') else 'plastic',4,**(dict(tint=.8) if name!='flannel' else dict(tint=np.array([2.6,2.3,1.9]))))
# ---- years of use
n1,n2=noise(p,24,4,51),noise(p,160,3,52); cl=~bt
if name=='canvas': wear=np.clip(smoothstep(.15*mm,1.3*mm,cvf)*.9+smoothstep(.5*mm,3.0*mm,cvl)*.25+np.exp(-(np.abs(shade-.5)/.5)**2)*0+smoothstep(.55,1,shade)*.35,0,1)*smoothstep(-.35,.35,n1+.5*n2); col=mix(col,S(166,150,118)*(1+.1*n2)[...,None],wear*.36*cl); r=np.where(cl,np.clip(r+.10*wear,0,.95),r)
if name=='flannel': wear=np.clip(smoothstep(.1*mm,1.1*mm,cvf),0,1)*smoothstep(-.35,.35,n1+.5*n2); col=mix(col,col*1.45+.012,wear*.45*cl)
if name=='wool': wear=np.clip(smoothstep(.2*mm,1.6*mm,cvf),0,1)*smoothstep(-.3,.4,n1+.5*n2); col=mix(col,col*1.35+.008,wear*.4*cl)
if name=='shell': wear=np.clip(smoothstep(.1*mm,1.2*mm,cvf),0,1)*smoothstep(-.3,.4,n1+.5*n2); col=mix(col,col*1.3+.006,wear*.35*cl)
low=smoothstep(1.02,.82,p[...,2])*(np.abs(p[...,0])<.3); hand=sum(m*smoothstep(.12,.0,t) for m,t,_,_ in arm.values()); elb=sum(m*np.exp(-((t-.25)/.05)**2)*smoothstep(.9,.2,np.abs(a+1.75)) for m,t,a,_ in arm.values()); gr=smoothstep(.05,.75,noise(p,17,4,61)*.9+.25*n2+.35*low+.42*hand+.35*elb)*cl; col=mix(col,S(62,50,36)*(1+.15*n2)[...,None],gr*dict(canvas=.42,wool=.25,shell=.30,flannel=.25,cold=.30)[name]); r=np.where(cl,np.clip(r+.06*gr,0,.97),r)
col=col*(1-.42*np.clip(shade,0,1)*cl)[...,None]; col=mix(col,TH*(1+.15*n2)[...,None],np.clip(th,0,1)*.85*cl); ao=np.clip(AO,0,1); col=col*mix(np.array([.34,.32,.31]),np.ones(3),ao**1.15)
