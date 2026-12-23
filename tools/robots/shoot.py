# Ray-traced picture of what the game draws: the shipped robots.bin and pictures, posed by scene.mjs. python shoot.py scene.json out.jpg [width] [height]
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from common import *; import json,gzip,os
from PIL import Image
OUT='/home/user/late-to-the-gallows/assets/models/robots/'; ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
b=open(OUT+'robots.bin','rb').read(); b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b; n=int.from_bytes(b[:4],'little'); H=json.loads(b[4:4+n]); B0=4+n
S=json.load(open(sys.argv[1])); w=int(sys.argv[3]) if len(sys.argv)>3 else 800; h=int(sys.argv[4]) if len(sys.argv)>4 else 600; im=lambda f:np.asarray(Image.open(OUT+f).convert('RGB')).astype(np.float32)/255
used={H['types'][r['type']]['page'] for r in S['robots'] if r['lod']==0}; PG={i:(lin(im(f'robots{i}_c.webp')),im(f'robots{i}_n.jpg'),im(f'robots{i}_m.jpg')) for i in used}; NAMES=np.asarray(Image.open(OUT+'names.webp').convert('L'))/255.
rd=lambda o,c,t,k:np.frombuffer(b,t,c*k,B0+o).reshape(c,k)
V=[];F=[];NN=[];UV=[];C=[];FL=[];RO=[];LO=[];o=0
for ri,r in enumerate(S['robots']):
    T=H['types'][r['type']]; l=T['lods'][r['lod']]; nv=l['verts']; p=rd(l['p'],nv,np.int16,4)/32767.; p3=p[:,:3]*T['e']+np.array(T['c']); nr=rd(l['n'],nv,np.int8,4)/127.; bo=rd(l['b'],nv,np.uint8,4).astype(int); f=rd(l['i'],l['tris'],np.uint16,3).astype(np.int64); D=np.array(r['row'],np.float32); Mx=D[:184*4][:len(T['bones'])*12].reshape(-1,3,4)
    m=Mx[bo[:,0]]*(1-bo[:,2,None,None]/255.)+Mx[bo[:,1]]*(bo[:,2,None,None]/255.); q=np.einsum('nij,nj->ni',m[:,:,:3],p3)+m[:,:,3]; nn=np.einsum('nij,nj->ni',m[:,:,:3],nr[:,:3]); dr=bo[:,3]>>4; fl=bo[:,3]&15; mask=int(D[184*4+14]+.5); gone=(dr>0)&(((mask>>np.maximum(dr-1,0))&1)==0)|(fl==5)|(np.abs(m[:,:,:3]).sum((1,2))<.1); f=f[~gone[f].any(1)]
    if r['lod']==0: u=rd(l['u'],nv,np.uint16,2); uv=u/65535.; c=np.c_[(u[:,0]&255)/255.,(u[:,0]>>8)/255.,(u[:,1]&255)/255.,np.zeros(nv)]
    else: uv=np.zeros((nv,2)); c=rd(l['u'],nv,np.uint8,4)/255.; c=np.c_[c,]
    V.append(q);NN.append(nn/np.maximum(np.linalg.norm(nn,axis=1),1e-9)[:,None]);UV.append(uv);C.append(np.c_[c,nr[:,3]]);F.append(f+o);FL.append(np.where(r['lod']==0,fl,fl+16));RO.append(np.full(len(f),ri));o+=nv
V,F,NN,UV,C,FL,RO=[np.concatenate(x) for x in(V,F,NN,UV,C,FL,RO)]; G=np.array(S['ground']); n0=len(F); gx=(np.arange(41*41)%41-20)*.5; gz=(np.arange(41*41)//41-20)*.5; gi=np.array([(a,a+41,a+1) for a in range(40*41) if a%41<40]+[(a+1,a+41,a+42) for a in range(40*41) if a%41<40]); V=np.r_[V,np.c_[gx,G,gz]]; F=np.r_[F,gi+o]; g=np.zeros((len(gi),3))
PR=[np.array(r['row'][184*4:184*4+20]) for r in S['robots']]+[None]; RO=np.r_[RO,np.full(len(gi),len(PR)-1)]; LN=np.r_[NN[F[:n0]],np.repeat(fnormal(V,F[n0:])[0][:,None],3,1)]; UV=np.r_[UV,np.zeros((41*41,2))]; C=np.r_[C,np.tile([.42,.36,.28,0,.9],(41*41,1))]; FL=np.r_[FL,np.full(41*41,99)]
def col(t,ba,n,p):
    f=F[t]; uv=(UV[f]*ba[...,None]).sum(1); cc=(C[f]*ba[...,None]).sum(1); fl=FL[f[:,0]]; ro=RO[t]; c=cc[:,:3]**2; ta=(cc[:,3]>.75)[:,None]; tb=(cc[:,3]>.25)[:,None]&~ta; r=np.abs(cc[:,4]); m=n.copy(); P=np.stack([np.zeros(20) if x is None else x for x in PR])[ro]; A,B_=P[:,:3],P[:,4:7]; c=np.where(fl[:,None]>=16,c*np.where(ta,A,1)*np.where(tb,B_,1),c); gr=fl==99; c[gr]=.18*np.array([1,.86,.68]); r[gr]=.95; em=np.zeros_like(c)
    for pg in PG:
        k=np.flatnonzero((fl<16)&(np.array([H['types'][S['robots'][x]['type']]['page'] if x<len(S['robots']) else -1 for x in range(len(PR))])[ro]==pg))
        if not len(k): continue
        z0,z1,z2=PG[pg]; q=lambda z:z[np.clip((uv[k,1]*len(z)).astype(int),0,len(z)-1),np.clip((uv[k,0]*len(z)).astype(int),0,len(z)-1)]; x0,x1,x2=q(z0),q(z1).copy(),q(z2); a=ss(.6,.88,x2[:,2])[:,None]; b2=ss(.12,.4,x2[:,2])[:,None]*(1-a); y=x0*(1+(A[k]-1)*a)*(1+(B_[k]-1)*b2)*x2[:,:1]*(1-.3*x2[:,1:2]); fk=fl[k]
        y=np.where((fk==4)[:,None],cc[k,:3]**2,y); j=fk==6; kk=np.floor(P[k,12]*15.99); X=(kk%2+uv[k,0])*.5; Yy=(np.floor(kk*.5)+uv[k,1])*.09375; ink=NAMES[np.clip((Yy*len(NAMES)).astype(int),0,len(NAMES)-1),np.clip((X*NAMES.shape[1]).astype(int),0,NAMES.shape[1]-1)]; y=np.where(j[:,None],np.where(ink[:,None]>.5,[.012,.013,.03],[.47,.41,.27]),y)
        j=fk==7; dn=np.floor(uv[k,0]*2); vv=np.where(dn<.5,np.floor(P[k,13]/10),P[k,13]%10); X=(vv*102+2+(uv[k,0]*2%1)*98)/1024; Yy=(790+uv[k,1]*212)/1024; ink=NAMES[np.clip((Yy*len(NAMES)).astype(int),0,len(NAMES)-1),np.clip((X*NAMES.shape[1]).astype(int),0,NAMES.shape[1]-1)]; y=np.where(j[:,None],np.where(ink[:,None]>.5,np.where((A[k].mean(1)>.22)[:,None],.02,.62),A[k]*.9),y)
        for code,e in((1,P[k,8:11]),(2,np.array([1,.82,.55])*P[k,11:12]),(3,y*3*P[k,15:16]),(9,np.array([.9,.04,.02])*P[k,11:12]*.5)): y=np.where((fk==code)[:,None],y+e*.35,y)
        c[k]=y; r[k]=x1[:,2]; g_=F[t[k]]; e1=V[g_[:,1]]-V[g_[:,0]]; e2=V[g_[:,2]]-V[g_[:,0]]; du=UV[g_[:,1]]-UV[g_[:,0]]; dv=UV[g_[:,2]]-UV[g_[:,0]]; Gm=np.cross(e1,e2); g2=np.maximum((Gm*Gm).sum(1),1e-24)[:,None]; c1=np.cross(e2,Gm)/g2; c2=np.cross(Gm,e1)/g2; nn=n[k]; Gu=c1*du[:,:1]+c2*dv[:,:1]; Gv=c1*du[:,1:]+c2*dv[:,1:]; Gu-=nn*(Gu*nn).sum(1)[:,None]; Gv-=nn*(Gv*nn).sum(1)[:,None]; sc=1/np.sqrt(np.maximum(np.maximum((Gu*Gu).sum(1),(Gv*Gv).sum(1)),1e-24))[:,None]; xy=x1[:,:2]*2-1; xy[(fk>3)&(fk<9)]=0; zz=np.sqrt(np.clip(1-(xy**2).sum(1),.05,1)); Q=Gu*sc*xy[:,:1]+Gv*sc*xy[:,1:]+nn*zz[:,None]; m[k]=Q/np.linalg.norm(Q,axis=1)[:,None]
    return c,np.clip(r,.06,1),m
pics=[]
for i,cm in enumerate(S['cams']): fn=sys.argv[2].replace('.jpg',f'_{i}.jpg'); shot(fn,V,F,None,eye=cm['eye'],at=cm['at'],fov=cm['fov'],w=w,h=h,ao=int(os.environ.get('AO','8')),nor=LN,colfn=col,ground=False); pics.append(Image.open(fn))
I=Image.new('RGB',(w*len(pics),h)); [I.paste(x,(i*w,0)) for i,x in enumerate(pics)]; I.save(sys.argv[2],quality=90); print(sys.argv[2],len(F))
