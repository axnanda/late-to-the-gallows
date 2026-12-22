# hood.py <up|down> : the hood of the cold coat
import sys; sys.path.insert(0,sys.path[0]); from gear import *
name=sys.argv[1]; g=Gear('hood-'+name,(1024,1024)); D0=load('top_cold'); ids=D0['neck']; L=D0['v'][ids]; Lw=D0['w'][ids]; c=L.mean(0); an=np.arctan2(L[:,0]-c[0],L[:,1]-c[1]); o=np.argsort(an); L,an,Lw=L[o],an[o],Lw[o]; print('neck',L.min(0).round(3),L.max(0).round(3))
M=88; A_=np.arange(M)/M*2*np.pi-np.pi; ip=lambda Y,a: np.stack([np.interp((a+np.pi)%(2*np.pi)-np.pi,np.r_[an-2*np.pi,an,an+2*np.pi],np.r_[Y[:,k],Y[:,k],Y[:,k]]) for k in range(Y.shape[1])],1); N0,Nw=ip(L,A_),ip(Lw,A_)
if name=='up':
    T=np.array([(1.520,.084,.098,.108),(1.555,.092,.122,.118),(1.60,.106,.138,.130),(1.65,.117,.142,.140),(1.70,.122,.139,.147),(1.745,.120,.132,.145),(1.785,.107,.119,.131),(1.815,.086,.097,.106),(1.834,.060,.068,.074),(1.846,.032,.036,.039),(1.850,.012,.014,.015)]); zz=np.r_[np.linspace(1.520,1.785,44),np.linspace(1.791,1.815,6),np.linspace(1.820,1.850,7)]; R=[]
    for z in zz:
        rx,yf,yb=(np.interp(z,T[:,0],T[:,k]) for k in(1,2,3)); s,co=np.sin(A_),np.cos(A_); p=2.25; k=(np.abs(s)**p+np.abs(co)**p)**(-1/p); y=np.where(co>0,yf,yb)*co*k; R.append(np.stack([rx*s*k,y+.004,np.full(M,z)],1))
    R=np.array(R); from scipy.ndimage import gaussian_filter1d as gf; R=gf(R,1.5,axis=0,mode='nearest'); pre=[np.c_[N0[:,:2]*(1-t**.7)+R[0][:,:2]*t**.7,N0[:,2]*(1-t**1.5)+R[0][:,2]*t**1.5] for t in np.linspace(0,1,8)[:-1]]; R=np.concatenate([np.array(pre),R]); n=len(R)
    fw=lambda P: (np.abs(P[...,0]/.080)**2.4+np.abs((P[...,2]-1.668)/.108)**2.4)**(1/2.4) # the face window
    d=R-np.array([0,0,1.68]); d/=np.linalg.norm(d,axis=-1,keepdims=True); f1=noise(R*np.array([9,9,16]),1,3,5); f2=noise(R*np.array([20,20,34]),1,3,9); near=np.where(R[...,1]>.02,smoothstep(1.02,1.5,fw(R)),1.); rad=np.where(R[...,1]>.02,np.cos(np.arctan2(R[...,0]/.08,(R[...,2]-1.668)/.108)*34)*np.exp(-((fw(R)-1.15)/.16)**2)*(fw(R)>1),0); soft=smoothstep(1.50,1.56,R[...,2])*smoothstep(1.852,1.80,R[...,2]); R=R+d*((.0065*f1*near+.003*f2*near+.0016*rad)*soft)[...,None]
    V=np.r_[R.reshape(-1,3),[R[-1].mean(0)+[0,0,.0015]]]; q=lambda j,i:j*M+i%M; F=[]
    for j in range(n-1):
        for i in range(M): F+=[[q(j,i),q(j,i+1),q(j+1,i+1)],[q(j,i),q(j+1,i+1),q(j+1,i)]]
    F+=[[q(n-1,i),q(n-1,i+1),n*M] for i in range(M)]; F=np.array(F); a=V[F]; nn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); F=F[:,::-1] if (nn*(a.mean(1)-[0,0,1.66])).sum()<0 else F
    ts=smoothstep(1.50,1.60,V[:,2])[:,None]; H1=onebone(1,Head=1.); W_=np.r_[np.repeat(Nw[None],n,0).reshape(-1,57),Nw[:1]]*(1-ts)+H1*ts
    uu=np.stack([(np.arange(M)/M*.66)[None].repeat(n,0),np.r_[0,np.cumsum(np.linalg.norm(np.diff(R,axis=0),axis=2).mean(1))][:,None].repeat(M,1)],-1).reshape(-1,2); uu=np.r_[uu,[[.33,uu[-1,1]+.012]]]; Fu=F.copy(); pole=n*M; U=uu[Fu]; w=np.where(F==pole,np.nan,U[:,:,0]); jump=np.nanmax(w,1)-np.nanmin(w,1)>.3; U[jump]=np.where((U[jump][:,:,:1]<.3),U[jump]+[.66,0],U[jump]); isp=(F==pole); w=np.where(isp,np.nan,U[:,:,0]); U[:,:,0]=np.where(isp,np.nanmean(w,1)[:,None],U[:,:,0])
    # cut the window exactly: vertices near the line are laid on it, the other edges are split
    f_=fw(V)-1; f_[V[:,1]<.03]=1; E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0)
    for _ in range(2):
        c_=f_[E[:,0]]*f_[E[:,1]]<0; e=E[c_]; tt=f_[e[:,0]]/(f_[e[:,0]]-f_[e[:,1]])
        for (x,y),u in zip(e,tt):
            if u<.34 and f_[x]!=0 and f_[y]!=0: V[x]=V[x]*(1-u)+V[y]*u; f_[x]=0
            elif u>.66 and f_[y]!=0 and f_[x]!=0: V[y]=V[x]*(1-u)+V[y]*u; f_[y]=0
    new={}; Vn,Wn=[],[]; Fo,Uo=[],[]
    def mid(x,y):
        k=(min(x,y),max(x,y)); u=f_[k[0]]/(f_[k[0]]-f_[k[1]])
        if k not in new: new[k]=len(V)+len(Vn); Vn.append(V[k[0]]*(1-u)+V[k[1]]*u); Wn.append(W_[k[0]]*(1-u)+W_[k[1]]*u)
        return new[k],(u if x==k[0] else 1-u)
    for t3,u3 in zip(F,U):
        s=np.sign(f_[t3]); 
        if (s>=0).all() and s.any(): Fo.append(t3); Uo.append(u3); continue
        if (s<=0).all(): continue
        pt=[]; 
        for a0 in range(3):
            b0=(a0+1)%3
            if s[a0]>=0: pt.append((t3[a0],u3[a0]))
            if s[a0]*s[b0]<0: i_,u=mid(t3[a0],t3[b0]); pt.append((i_,u3[a0]*(1-u)+u3[b0]*u))
        for k in range(1,len(pt)-1): Fo.append([pt[0][0],pt[k][0],pt[k+1][0]]); Uo.append([pt[0][1],pt[k][1],pt[k+1][1]])
    V=np.r_[V,np.array(Vn).reshape(-1,3)]; W_=np.r_[W_,np.array(Wn).reshape(-1,57)]; F=np.array(Fo); U=np.array(Uo)
    sub=np.unique(F); rm=np.full(len(V),-1); rm[sub]=np.arange(len(sub)); V,W_,F=V[sub],W_[sub],rm[F]; qh=3.4*mm
    for l in sorted(loops(F,len(V)),key=len)[::-1][:3]:
        z_=V[l].mean(0)[2]; 
        if z_>1.60 and z_<1.75 and len(l)>30: V,F,U,W_,_=hem(V,F,U,W_,l,[(.9*qh,.6*qh),(1.3*qh,1.6*qh),(.6*qh,2.6*qh),(-.8*qh,2.7*qh),(-1.5*qh,1.6*qh),(-1.5*qh,0),(-1.8*qh,-9*mm),(-2.6*qh,-20*mm)],smooth_n=8)
    g.add('quilt',(V,F,U,W_),keep=1.1)
    for s in(-1,1): t=np.linspace(0,1,14); q=np.array([[s*(.030+.012*k),.128+.012*np.sin(k*3),1.556-.115*k] for k in t]); v,f,u,ww=tube(q,.0022,7,w=np.repeat(onebone(1,Spine2=.6,Neck=.4),14,0)); g.add('cord',(v,f,u,ww),keep=.5); v,f,u=rbox((.010,.009,.018),.003,2); g.add('plastic',(v+q[-1],f,u,np.repeat(ww[:1],len(v),0)),keep=.4)
else:
    K=60; ta=np.linspace(.40,2*np.pi-.40,K); P0,Pw=ip(L,ta),ip(Lw,ta); bk=np.clip((1-np.cos(ta))/2,0,1); od=np.stack([np.sin(ta),np.cos(ta),0*ta],1); m=40; ph=np.arange(m)/m*2*np.pi; R=[]
    for i in range(K):
        b=bk[i]; ro=.012+.034*b**1.6; ht=.020+.040*b**1.6; drop=.050*b**2.2; ce=P0[i]+od[i]*(ro*.95+.004)+np.array([0,0,.016+.010*b-drop*.35]); x,y=np.cos(ph),np.sin(ph); r=ce+od[i]*(x*ro)[:,None]+np.array([0,0,1.])*(y*ht)[:,None]-np.array([0,0,1.])*(np.clip(x,0,1)*drop)[:,None]; R.append(r)
    R=np.array(R); d=R-R.mean(1,keepdims=True); d/=np.linalg.norm(d,axis=-1,keepdims=True); f1=noise(R*np.array([26,26,40]),1,3,5); f2=np.cos(np.linspace(0,1,K)[:,None]*70+4*noise(R*10,1,2,4)); R=R+d*((.0070*f1+.0028*f2)*np.clip(bk*1.6+.2,0,1)[:,None])[...,None]; v,f,u=rings(R); W_=np.r_[np.repeat(Pw,m,0),np.repeat(Pw[:1],m+1,0),np.repeat(Pw[-1:],m+1,0)]; g.add('quilt',(v,f,u,W_),keep=1.)
g.finish(5200 if name=='up' else 3200,dirt=.3,aod=.08)
