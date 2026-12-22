"""How cloth looks: colour, height, roughness from a scan and a few rules."""
from handlib import *
def rs(c,k=1.): return c**k
def fabric(kind, uv, p, seed=0):
    """uv metres (v along the grain), p position (for noise) -> col, height, rough"""
    n1,n2,n3=noise(p,9,3,seed+1),noise(p,55,3,seed+2),noise(p,900,2,seed+3); o=np.array([.03*seed,.05*seed])
    if kind in('canvas','cord'):
        base=S(118,104,76) if kind=='canvas' else S(74,58,42); L=rel(scan('denim_fabric_05',uv+o,.27)); D_=scan('denim_fabric_05',uv+o,.27,'Displacement'); D_=D_ if D_.ndim==2 else D_[...,0]; c=base*(L**1.1)[...,None]*(1+.10*n1+.06*n2)[...,None]; h=.10*mm*(D_-.5); r=.80+.05*n2
        if kind=='cord': w=np.cos(uv[...,0]*2*np.pi/(2.6*mm)); h+=.42*mm*np.sqrt(np.clip((w+1)/2,0,1)); c=c*(.45+.62*np.clip((w+1)/2,0,1)**.6)[...,None]; r=.93
        else: # wax: darker, blotchy, a little shine where it is thick
            wx=smoothstep(-.7,.7,n1+.4*n2); c=c*mix(np.ones(3),S(205,196,178)/S(255,255,255),wx)*(1-.05*wx)[...,None]; r=r-.17*wx
    elif kind=='wool':
        L=rel(scan('caban',uv+o,.34)); D_=scan('caban',uv+o,.34,'Displacement'); D_=D_ if D_.ndim==2 else D_[...,0]; ck=.076; f=lambda t,s: smoothstep(-s,s,np.abs(((t/ck)%1)-.5)-.25); a,b_=f(uv[...,0]+.0004*n3,.035),f(uv[...,1]+.0004*n3,.035); tw=.5+.5*np.sign(np.sin((uv[...,0]+uv[...,1])*2*np.pi/(3.2*mm))); g1,g2=S(74,78,58),S(35,37,33); k=np.clip((a+b_)/2,0,1); k=np.where(np.abs(k-.5)<.3,np.where(tw>.5,.78,.22),k); c=mix(g1,g2,k)*(L**1.4)[...,None]*(1+.08*n1+.10*n2+.10*n3)[...,None]; h=.35*mm*(D_-.5)+.05*mm*n3; pl=worley(p,150,seed)[0]; pm=np.exp(-(pl/.16)**2)*smoothstep(.0,.4,n1+.3*n2); h+=.35*mm*pm; c=c*(1+.35*pm)[...,None]; r=np.full(n1.shape,.95)
    elif kind=='shell':
        L=rel(scan('bi_stretch',uv+o,.20)); D_=scan('bi_stretch',uv+o,.20,'Displacement'); D_=D_ if D_.ndim==2 else D_[...,0]; c=S(74,80,71)*(L**.9)[...,None]*(1+.05*n1+.04*n2)[...,None]; h=.05*mm*(D_-.5); r=.74+.04*n2
    elif kind=='fleece':
        L=rel(scan('polar_fleece',uv+o,.24)); D_=scan('polar_fleece',uv+o,.24,'Displacement'); D_=D_ if D_.ndim==2 else D_[...,0]; c=S(54,58,54)*(L**1.4)[...,None]*(1+.08*n2)[...,None]; h=.6*mm*(D_-.5); r=np.full(n1.shape,.96)
    elif kind=='flannel':
        L=rel(scan('terlenka',uv+o,.20)); D_=scan('terlenka',uv+o,.20,'Displacement') if os.path.exists(f'{DL}/ph/terlenka_Displacement_2k.jpg') else np.full(n1.shape,.5); D_=D_ if D_.ndim==2 else D_[...,0]; ck=.058; X_=(uv[...,0]+.00025*n3)/ck%1; Y_=(uv[...,1]+.00025*n3)/ck%1; bd=lambda t,c0,w: smoothstep(w+.008,w-.008,np.abs(t-c0)); dk=lambda t: np.clip(bd(t,.25,.13)+.9*bd(t,.62,.018)+.9*bd(t,.70,.018),0,1); lt=lambda t: bd(t,.86,.013); tw=((uv[...,0]+uv[...,1])/(1.1*mm))%1<.5
        red,blk,crm=S(112,58,42),S(38,34,32),S(168,140,108); a,b_=dk(X_),dk(Y_); k=np.where(tw,a,b_)*.55+(a+b_)*.225; c=mix(red,blk,k); l=np.where(tw,lt(X_),lt(Y_))*.8; c=mix(c,crm,l*.7); c=c*(L**1.1)[...,None]*(1+.07*n1+.09*n2+.07*n3)[...,None]; h=.05*mm*(D_-.5)+.015*mm*n3; r=np.full(n1.shape,.94)
    elif kind=='cordura':
        L=rel(scan('hessian_230',uv+o,.10)) if 0 else 1; s_=2*np.pi/(1.15*mm); g=np.sin(uv[...,0]*s_)*np.sin(uv[...,1]*s_); c=S(92,86,66)*np.ones(p.shape)*(1+.05*n1+.05*n2+.10*g+.05*n3)[...,None]; h=.05*mm*g; r=.84+.04*n2
    elif kind=='webbing':
        s_=2*np.pi/(1.5*mm); g=np.sin(uv[...,1]*s_+np.sign(np.sin(uv[...,0]*s_*.6))*1.57); c=S(86,81,63)*np.ones(p.shape)*(1+.05*n1+.12*g+.05*n3)[...,None]; h=.09*mm*g+.05*mm*np.sin(uv[...,0]*s_*.6); r=.78+.04*n2
    elif kind=='leather':
        L=rel(scan('brown_leather',uv+o,.36)); w1,w2=worley(p,700,seed); c=S(84,58,38)*(L**1.1)[...,None]*(1+.12*n1+.06*n2)[...,None]; crk=np.exp(-(noise(p,170,3,seed+5)/.05)**2)*smoothstep(-.1,.35,n1); h=.05*mm*np.clip((w2-w1)*2.5,0,1)-.10*mm*crk; c=c*(1-.35*crk)[...,None]; r=.56+.10*n2+.1*crk
    elif kind=='rubber': c=S(44,42,39)*np.ones(p.shape)*(1+.07*n1+.05*n2)[...,None]; h=.02*mm*n3; r=.66+.08*n2
    elif kind=='felt': c=S(104,96,82)*np.ones(p.shape)*(1+.10*n2+.13*n3)[...,None]; h=.12*mm*n3+.08*mm*n2; r=np.full(n1.shape,.97)
    elif kind=='metal': c=S(116,112,104)*np.ones(p.shape)*(1+.1*n2)[...,None]; h=.02*mm*n3; r=np.clip(.42+.15*n1+.1*n2,.25,.7)
    elif kind=='horn': c=mix(S(48,38,28),S(116,92,64),smoothstep(-.2,.5,noise(p,260,3,seed)))*1.; h=0*n1; r=np.full(n1.shape,.42)
    elif kind=='plastic': c=S(46,47,45)*np.ones(p.shape)*(1+.05*n2)[...,None]; h=.03*mm*n3; r=.58+.05*n2
    elif kind=='quilt': # matte outer cloth over wadding, sewn through in diamonds
        L=rel(scan('bi_stretch',uv+o,.20)); s_=.052; a,b_=(uv[...,0]+uv[...,1])/2**.5,(uv[...,0]-uv[...,1])/2**.5; da,db=(np.abs((t/s_+.5)%1-.5)*s_ for t in(a,b_)); d_=np.minimum(da,db); al=np.where(da<db,b_,a); t_,sh_=stitch(d_,al,0,3.4*mm,2.3*mm,.30*mm); big=smoothstep(-.12,.12,noise(p,5.5,4,77)+.25*n2); c=mix(S(88,84,66),S(60,62,50),big*.8)*(L**.8)[...,None]*(1+.05*n1+.05*n2)[...,None]; h=2.4*mm*(1-np.exp(-(d_/(8.5*mm))**1.3))+.35*mm*n2*smoothstep(0,.01,d_)+sh_; c=c*(1-.30*np.exp(-(d_/(2.0*mm))**2))[...,None]; c=mix(c,S(66,64,52),np.clip(t_,0,1)*.7); r=.93+.02*n2
    elif kind=='nylon': c=S(70,74,64)*np.ones(p.shape)*(1+.05*n1)[...,None]; h=.02*mm*np.sin(uv[...,0]*2*np.pi/(.7*mm)); r=np.full(n1.shape,.62)
    elif kind=='knit': u_,v_=uv[...,0],uv[...,1]; kh,kr=knit(u_,v_,3.4*mm,2.6*mm,seed); c=mix(S(62,68,54),S(88,92,74),kr*.6+.2+.2*n2)*(.45+.72*kh)[...,None]*(1+.12*n3)[...,None]; h=.8*mm*kh+.06*mm*n3; r=np.full(n1.shape,.95)
    else: raise ValueError(kind)
    return c,h,np.clip(r,.2,.98)
def seam_line(d, along, p, wid=2.6*mm, amp=.55*mm, col=True, rows=2, pitch=3.2*mm):
    """a pressed seam with stitching both sides. d >= 0 distance to it. -> height, thread mask, shade"""
    h=amp*np.exp(-(d/(wid*.75))**4)-.30*mm*np.exp(-(d/(.35*mm))**2); m,sh=stitch(d,along,wid*1.25,pitch,pitch*.68,.30*mm); return h+sh,m,np.exp(-((d-wid*1.25)/(1.3*mm))**2)
def pucker(d, along, seed, p, reach=9*mm, amp=.35*mm): return amp*np.exp(-(d/reach)**2)*noise(np.stack([along*150,np.zeros_like(along)+seed,d*20],-1),1,2,seed)
