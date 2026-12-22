# boots.py <pac|hiker|mocs>
import sys; sys.path.insert(0,sys.path[0]); from cloths import *; from fit import *
name=sys.argv[1]; reset(); B=base(); b=B['bones']; a_=np.radians(9.2); f_=np.array([np.sin(a_),np.cos(a_),0]); l_=np.array([np.cos(a_),-np.sin(a_),0]); O=np.array([.1175,-.015,0]); ip=np.interp; TOP=dict(pac=.275,hiker=.225,mocs=.215)[name]
fat=dict(pac=1.07,hiker=1.02,mocs=.96)[name]; sl0=dict(pac=.016,hiker=.017,mocs=.005)[name]
def ringset(M=40):
    """rings from the top of the shaft, round the heel, to the toe"""
    R=[]; ph=np.arange(M)/M*2*np.pi # 0 = front/top of the ring, pi = back/bottom
    piv=np.array([.052,.108]); sw=1 if name!='mocs' else .93
    for z in np.linspace(TOP,.150,9): k=(z-.15)/(TOP-.15); hw=ip(k,[0,1],[.0405,.0475])*sw*(1.02 if name=='pac' else 1); fr=ip(k,[0,.3,1],[.040,.036,.041])*sw; bk=ip(k,[0,.4,1],[.063,.062,.069])*sw; R.append(('h',z,hw,fr,bk))
    out=[]
    for _,z,hw,fr,bk in R: c=np.cos(ph); s=np.sin(ph); rad=np.where(c>0,fr,bk); out.append(np.stack([c*rad-.008,s*hw*(1-.06*np.maximum(c,0)**2),np.full(M,z)],1))
    # the bend: fan of planes through the instep
    TH=np.linspace(0,1,13)[1:]; heel=[(-.071,.150),(-.073,.128),(-.077,.105),(-.081,.082),(-.083,.060),(-.082,.040),(-.078,.022),(-.066,sl0+.001),(-.045,sl0),(-.018,sl0),(.010,sl0+.002),(.034,sl0+.003),(.056,sl0+.002)]
    top=[(.032,.150),(.037,.140),(.042,.131),(.047,.123),(.051,.116),(.055,.110),(.059,.105),(.063,.101),(.067,.097),(.071,.094),(.075,.0915),(.079,.089),(.083,.0865)]; hp=curve(np.c_[np.array(heel),np.zeros(13)],13)[:,:2]; tp_=np.array(top); W_=ip(np.linspace(0,1,13),[0,.35,.6,.8,1],[.0405,.0395,.0385,.0385,.0415])*fat
    for i in range(1,13):
        t,h=tp_[i],hp[i]; c=(t+h)/2; d=(t-h)/2; q=i/12; co,si=np.cos(ph),np.sin(ph); pw=ip(q,[0,.5,1],[1,.86,.74]); X_=np.sign(co)*np.abs(co)**np.where(co<0,pw,1); Y_=np.sign(si)*np.abs(si)**np.where(co<0,pw,1); wd=W_[i]*np.where(co>0,1-ip(q,[0,1],[.06,.26])*co**2*np.abs(si)**.2,1.); out.append(np.stack([c[0]+d[0]*X_,Y_*wd,c[1]+d[1]*X_],1))
    F=np.array([.100,.118,.135,.151,.165,.177,.187,.1945,.1985]); rnd=dict(pac=1.10,hiker=1.0,mocs=.90)[name]; tz=np.array([.0795,.0735,.0690,.0655,.0625,.0580,.0510,.0420,.0320])*np.array([1,rnd**.5,rnd,rnd,rnd,rnd,rnd,rnd,rnd]); hw=np.array([.0455,.0482,.0492,.0482,.0455,.0405,.0325,.0215,.0085])*fat; sp=np.array([0,0,.0005,.001,.002,.0035,.0055,.0075,.0105])*1.0; cx=np.array([.0,.0005,.001,.001,.0,-.001,-.0025,-.004,-.005])
    for F_,z1,w_,s_,c0 in zip(F,tz,hw,sp,cx): z0=sl0+s_; co,si=np.cos(ph),np.sin(ph); X_=np.sign(co)*np.abs(co)**np.where(co<0,.70,.92); Y_=np.sign(si)*np.abs(si)**np.where(co<0,.70,.86); cz=(z0+z1)/2; out.append(np.stack([np.full(M,F_+(.002 if 0 else 0)),Y_*w_+c0,cz+(z1-z0)/2*X_],1))
    return np.array(out)
R=ringset(); n,M=R.shape[:2]; V=np.concatenate([R.reshape(-1,3),[[.2005,-.005,.030+sl0*.3]]]); F=[[j*M+i,j*M+(i+1)%M,(j+1)*M+(i+1)%M,(j+1)*M+i] for j in range(n-1) for i in range(M)]+[[(n-1)*M+i,(n-1)*M+(i+1)%M,n*M] for i in range(M)]; V=O+V[:,:1]*f_+V[:,1:2]*l_+np.c_[np.zeros((len(V),2)),V[:,2]]
o=mesh('u',V,F); me=o.data; me.uv_layers.new(name='uv')
for e in me.edges: # cut down the back of the shaft and along the middle of the sole, and round the sole edge
    x,y=sorted(e.vertices); e.use_seam=bool((x<n*M and y<n*M and x%M==M//2 and y%M==M//2) or (y-x==M and x%M==M//2))
unwrap(o); uvq=get_uv(o); Fq=[list(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o)
Vs,Fs,_,uvs=subdiv(V,Fq,None,uvq,2); nv=np.cross(Vs[Fs[:,1]]-Vs[Fs[:,0]],Vs[Fs[:,2]]-Vs[Fs[:,0]]); c=Vs[Fs].mean(1); ctr=Vs.mean(0)
if np.einsum('ij,ij->i',c,nv).sum()<0: Fs=Fs[:,::-1]; uvs=uvs[:,::-1]
loc=lambda P:((P-O)@f_,(P-O)@l_,P[...,2])
# ---- relief on the real mesh
N0=weldn(Vs,Fs); lf,ll,lz=loc(Vs); h=np.zeros(len(Vs)); up=smoothstep(.02,.05,lz)
for i,(p0,k) in enumerate(((.088,1.),(.103,.8),(.074,.7))): t=lf-p0-.25*np.abs(ll)**1.2+.004*noise(Vs,30,2,i); h-=up*smoothstep(.9,.2,np.abs(ll)/.06)*k*1.6*mm*np.exp(-(t/.0032)**2)*(N0[:,2]>.2); h+=up*k*.8*mm*np.exp(-((t-.006)/.005)**2)*(N0[:,2]>.2)   # creases where the toes bend
for i,z in enumerate((.125,.147,.172)): h+=smoothstep(.10,.13,lz)*(1.8 if name!='pac' else 1.2)*mm*(np.exp(-((lz-z-.004*noise(Vs,25,2,20+i)-.01*np.cos(np.arctan2(ll,lf)))/.005)**2)-.6*np.exp(-((lz-z-.010)/.005)**2))
h+=.5*mm*noise(Vs,40,3,5)
if name=='pac': rb=lz-(.088+.020*smoothstep(.03,.075,lf)*smoothstep(.12,.07,lf)*0); edge_=smoothstep(.0008,-.0008,rb); h+=1.9*mm*edge_+.9*mm*np.exp(-((rb+.004)/.0022)**2); h+=1.3*mm*smoothstep(.0008,-.0008,(.142-lf)+.16*np.abs(ll)**1.1*0+.25*ll**2/.04)*(lz>.03)
if name=='mocs': tc=np.hypot((lf-.085)/.078,ll/.034)-1; h+=1.2*mm*np.exp(-(tc*.034/.0025)**2)*(lz>.03)*(N0[:,2]>.1)
Vs=Vs+N0*h[:,None]; w=surf_weights(Vs,B,smooth_it=8,F=Fs); P=Piece('feet-'+name,(1024,1024)); P.add(Vs,Fs,uvs*np.sqrt(1.0) if 0 else metric(Vs,Fs,uvs),w,detail=8 if name=='pac' else 3,tag='upper',keep=1.)
hi=loops(Fs,len(Vs)); lp=max(hi,key=len) if hi else None
if lp is not None: q=2.6*mm; v2,f2,u2,w2,sr=hem(P.parts[0]['v'],Fs,P.parts[0]['uv'],w,lp,[(.3*q,.4*q),(0,.9*q),(-.8*q,1.0*q),(-1.5*q,.4*q),(-1.6*q,-6*mm),(-1.8*q,-30*mm)]); P.parts=[]; P.add(v2,f2,u2,w2,detail=3,tag='upper')
base_n=len(Vs)
# ---- the sole
ph=np.arange(64)/64*2*np.pi; k=(lz<sl0+.030); an=np.linspace(-.0835,.2015,40); wL=[]; 
for x in an: r_=np.abs(lf-x)<.010; r_=r_&k; wL.append((ll[r_].min() if r_.any() else np.nan,ll[r_].max() if r_.any() else np.nan))
wL=np.array(wL); g=~np.isnan(wL[:,0]); ol=np.r_[np.c_[an[g],wL[g,1]],np.c_[an[g],wL[g,0]][::-1]]; import scipy.spatial as ss; hu=ol[ss.ConvexHull(ol).vertices] if 0 else ol; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[hu,hu[:1]],axis=0),axis=1))]; t=np.linspace(0,d[-1],72,endpoint=False); ol=np.stack([ip(t,d,np.r_[hu[:,i],hu[:1,i]]) for i in(0,1)],1)
for _ in range(5): ol=(np.roll(ol,1,0)+2*ol+np.roll(ol,-1,0))/4
tn=np.roll(ol,-1,0)-np.roll(ol,1,0); no=np.c_[tn[:,1],-tn[:,0]]; no/=np.linalg.norm(no,axis=1,keepdims=True); no*=np.sign(((ol-ol.mean(0))*no).sum()); ex=dict(pac=2.6,hiker=3.8,mocs=.4)[name]*mm; ht=sl0+dict(pac=.010,hiker=.006,mocs=.004)[name]; prof=[(-6*mm,ht),(-.5*mm,ht),(ex-1.*mm,ht-.4*mm),(ex,ht-1.6*mm),(ex-.3*mm,ht*.55),(ex-.2*mm,.0035),(ex-1.8*mm,.0006),(-6*mm,.0004),(-16*mm,.0006)]
Rg=np.array([[(np.array([0,0,z])+O+(p[0]+n_[0]*e)*f_+(p[1]+n_[1]*e)*l_) for p,n_ in zip(ol,no)] for e,z in prof]); Rg[...,2]+=np.clip(((Rg-O)@f_-.135)/.065,0,1)**2*.009; arch=(np.array([z for _,z in prof])[:,None]<.0036)*smoothstep(-.014,-.008,(Rg-O)@f_)*smoothstep(.066,.036,(Rg-O)@f_); Rg[...,2]+=arch*dict(pac=.0075,hiker=.0065,mocs=0)[name]; sv,sf,su=rings(Rg); sw=surf_weights(sv,B,smooth_it=8,F=sf); P.add(sv,sf,su,sw,detail=8,tag='sole',keep=1.3,dens=.8)
# ---- laces over the tongue
Sf=Surf(Vs,Fs,P.parts[0]['uv'][:len(Fs)],w); pts=[]; lac=[]
if name!='mocs' or True:
    zs=np.array([[.090,.066],[.083,.084],[.066,.099],[.052,.114],[.041,.130],[.034,.148],[.031,.166],[.031,.186]])[(1 if name!='hiker' else 0):]
    for i,(x,z) in enumerate(zs):
        sp_=.019 if name!='mocs' else .015
        for m in(-1,1): p,nn,ww=Sf.near([O+f_*(x-.004)+l_*sp_*m+[0,0,z]]); pts.append((p[0],nn[0],ww[0],m,i)); v,f,u=lathe([(1.6*mm,-.2*mm),(1.7*mm,1.0*mm),(2.6*mm,1.1*mm),(3.6*mm,.7*mm),(4.0*mm,0),(3.8*mm,-.6*mm)],14); lac.append(('eye',(place(basis(p[0],nn[0]),v),f,u,np.repeat(ww,len(v),0))))
    for i in range(len(zs)-1):
        for m in(-1,1): A_=[q for q in pts if q[4]==i and q[3]==m][0]; C_=[q for q in pts if q[4]==i+1 and q[3]==-m][0]; t=np.linspace(0,1,9)[:,None]; mid=A_[0]*(1-t)+C_[0]*t; s_,n_,w_=Sf.near(mid); pa=s_+n_*((2.4+1.4*m*np.sin(t*2*np.pi)*.5+1.2)*mm*np.sin(np.pi*np.clip(t*1.0,.02,.98))**.4); v,f,u,ww=tube(pa,1.55*mm,8,w_); lac.append(('lace',(v,f,u,ww)))
for tg in('eye','lace'): g=[x for t_,x in lac if t_==tg]; g and P.add(*join(*g),detail=5 if tg=='lace' else 8,tag=tg,keep=.55 if tg=='lace' else .35)
if __import__('os').environ.get('DRY'):
    import types; from gear import preview; kd=dict(upper=dict(pac='leather',hiker='nylon',mocs='leather')[name],sole='rubber',lace='cord',eye='metal'); preview(types.SimpleNamespace(P=P,k=[dict(kind=kd[q['tag']],tint=np.ones(3)) for q in P.parts]),f'{W}/../out/dry_feet-{name}.jpg',views=((0,.15),(1.4,.1),(3.14159,.1),(.3,1.3)),px=520); print('feet',name,sum(len(q['f']) for q in P.parts)); sys.exit()
P.build(rays=56,aod=.10,pad=5); p=P.P; uv=P.uvmap; tag={q['tag']:i for i,q in enumerate(P.parts)}; part=P.part; lf,ll,lz=loc(p); N=P.N; up=part==tag['upper']; n1,n2,n3=noise(p,22,4,3),noise(p,120,3,4),noise(p,700,2,5); cvu=P.feat(np.r_[convex(Vs,Fs,16),np.zeros(len(P.V)-len(Vs))]); isin=P.feat(np.r_[np.zeros(len(Vs)),np.ones(len(P.parts[0]['v'])-len(Vs)),np.zeros(len(P.V)-len(P.parts[0]['v']))])
LT=dict(pac=np.array([1.05,1.0,.92]),hiker=np.array([.92,.86,.80]),mocs=np.array([1.55,1.5,1.35]))[name]; col,h,r=fabric('leather',uv,p,1); col=col*LT; th=np.zeros(up.shape); sh_=np.zeros(up.shape); rub=np.zeros(up.shape)
def sm_(m,d,al,off=2.0*mm,deep=.35,pitch=2.8*mm): 
    global h,th,sh_; a1,b1=stitch(d,al,off,pitch,pitch*.68,.26*mm); th=np.maximum(th,a1*m); h=h+m*(b1-deep*mm*np.exp(-((d)/(.5*mm))**2)); sh_=np.maximum(sh_,m*.8*np.exp(-(d/(1.1*mm))**2))
if name=='pac':
    c2,h2,r2=fabric('rubber',uv,p,2); c2=c2*np.array([1.05,1.02,.86]); rub=up*smoothstep(.0006,-.0006,lz-.088); col=mix(col,c2,rub); h=np.where(rub>.5,h2+.05*mm*n2,h); r=np.where(rub>.5,.52+.16*smoothstep(-.3,.4,n1)+.05*n2,r); sh_=np.maximum(sh_,up*np.exp(-((lz-.0895)/(1.2*mm))**2)); 
    for z in(.118,.205): sm_(up*(lz>.09)*(np.abs(ll)>.02),np.abs(lz-z-.02*np.clip(lf/.05,-1,1)),lf+ll)
if name=='hiker':
    tc=lf-.128+.35*ll**2/.05*.9; sm_(up*(lz>.026),np.abs(tc),ll); sm_(up*(lz>.026),np.abs(tc+.005),ll,0); q=np.abs(ll)-(.030+.0*lz); sm_(up*(lf>.0)*(lf<.10)*(lz>.05),np.abs(np.hypot(np.maximum(.098-lf,0)*.0,q)),lf+lz); hc=np.abs(lf+.030+.5*(lz-.06)); sm_(up*(lz<.11)*(lz>.02),hc,lz); sm_(up,np.abs(lz-.112-.10*np.maximum(-lf-.01,0)),lf+ll); rd=up*smoothstep(.0305,.0295,lz); c2,h2,r2=fabric('rubber',uv,p,2); col=mix(col,c2,rd); h=np.where(rd>.5,h2+.8*mm,h); r=np.where(rd>.5,r2,r); rub=rd
if name=='mocs':
    tc=(np.hypot((lf-.085)/.078,ll/.034)-1)*.034; m=up*(lz>.03)*(N[...,2]>.05); an=np.arctan2(ll/.034,(lf-.085)/.078); pk=np.cos(an*46); h=h+m*1.0*mm*np.exp(-((tc-.004)/.005)**2)*pk*(tc>0)*np.maximum(0,np.cos(an)*.5+.5); sm_(m,np.abs(tc),an*.05,.0,.7); fe=up*smoothstep(.0995,.1005,lz); c2,h2,r2=fabric('felt',uv,p,2); col=mix(col,c2,fe); h=np.where(fe>.5,h2,h); r=np.where(fe>.5,r2,r); sm_(up,np.abs(lz-.1),lf+ll)
m=part==tag['sole']; c2,h2,r2=fabric('rubber',uv,p,3); lug=smoothstep(-.2,.2,np.sin(lf*2*np.pi/.017)); h2=h2-2.2*mm*(lz<.0105)*(lug<.5)*(name!='mocs'); col=np.where(m[...,None],c2*(.85 if name!='mocs' else 1.2),col); h=np.where(m,h2,h); r=np.where(m,r2,r)
if name=='hiker': k=m*smoothstep(.0125,.0135,lz); col=mix(col,S(104,86,62)*(1+.1*n2)[...,None],k*.8)
m=part==tag.get('lace',99); c2,h2,r2=fabric('webbing',uv*np.array([1.,1.]),p,3); u_=uv[...,1]/(2.0*mm); br=np.sin((uv[...,0]/(9.7*mm)*4+u_)*2*np.pi)*np.sin((uv[...,0]/(9.7*mm)*4-u_)*2*np.pi); col=np.where(m[...,None],S(88,76,56)*(1+.25*br)[...,None]*(1 if name!='hiker' else .7),col); h=np.where(m,.12*mm*br,h); r=np.where(m,.85,r)
m=part==tag['eye']; c2,h2,r2=fabric('metal',uv,p,3); col=np.where(m[...,None],c2*np.array([.75,.66,.5]),col); h=np.where(m,h2,h); r=np.where(m,.46,r)
# tongue behind the laces is darker, edges rub light, soles and welt keep the dirt
gap=up*smoothstep(.012,.009,np.abs(ll))*(lf>.02)*(lz>.075)*(lf<.10)*(1-rub); col=col*(1-.45*gap)[...,None]; wear=np.clip(smoothstep(.1*mm,1.0*mm,cvu),0,1)*smoothstep(-.35,.35,n1+.5*n2)*up; col=mix(col,col*1.55+.01,wear*.5*(1-.6*rub)); r=np.clip(r+.08*wear,0,.95); col=mix(col,S(140,122,92)*np.ones(3),np.clip(th,0,1)*.7); col=col*(1-.45*np.clip(sh_,0,1))[...,None]
mud=smoothstep(.050,.0,lz+.018*n1+.008*n2)*.8+.25*smoothstep(.1,.6,n1); mc=S(74,58,40)*(1+.25*n2+.1*n3)[...,None]; mud=np.clip(mud,0,1)*(1-.0*rub); col=mix(col,mc,mud*.72); r=np.clip(mix(r,.92,mud*.8),0,.96); h=h+.25*mm*mud*n2; col=col*mix(np.array([.30,.29,.28]),np.ones(3),np.clip(P.ao,0,1)**1.15); col=col*(1-.6*isin)[...,None]
P.finish(col,h,r,4200,lods=(.32,.10),mirror=list(range(len(P.parts))),err=(.004,.015,.05))
