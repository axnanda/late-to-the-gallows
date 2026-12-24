import struct, numpy as np
class B:
    def __init__(s,p):
        b=s.b=open(p,'rb').read(); o=12; s.blk=[]; s.at={}
        while True:
            c=b[o:o+4]; n,old,ix,cnt=struct.unpack_from('<iQii',b,o+4); s.blk.append((c,o+24,n,old,ix,cnt)); s.at[old]=(o+24,n,ix,cnt)
            if c==b'ENDB': break
            o+=24+n
        d=next(x for x in s.blk if x[0]==b'DNA1'); o=d[1]+8; k=struct.unpack_from('<i',b,o)[0]; o+=4; N=[]
        for _ in range(k): e=b.index(b'\0',o); N.append(b[o:e].decode()); o=e+1
        al=lambda o:d[1]+(o-d[1]+3)//4*4
        o=al(o)+4; k=struct.unpack_from('<i',b,o)[0]; o+=4; T=[]
        for _ in range(k): e=b.index(b'\0',o); T.append(b[o:e].decode()); o=e+1
        o=al(o)+4; L=np.frombuffer(b,'<i2',k,o); o=al(o+2*k)+4; k=struct.unpack_from('<i',b,o)[0]; o+=4; s.S=[]
        for _ in range(k):
            t,n=struct.unpack_from('<hh',b,o); o+=4; f={}; off=0
            for _ in range(n):
                a,q=struct.unpack_from('<hh',b,o); o+=4; nm=N[q]; m=1
                for z in nm.split('[')[1:]: m*=int(z[:-1])
                sz=(8 if nm[0] in "*(" else int(L[a]))*m; f[nm.split('[')[0].strip('*()')]=(off,T[a],nm[0] in '*(',m,sz); off+=sz
            s.S.append((T[t],f,int(L[t])))
        s.byname={t:(f,l) for t,f,l in s.S}
    def get(s,o,t,f):
        off,ty,ptr,m,sz=s.byname[t][0][f]; o+=off
        if ptr: return struct.unpack_from('<Q',s.b,o)[0]
        c={'int':'i','float':'f','short':'h','char':'c'}.get(ty)
        if ty=='char' and m>1: return s.b[o:o+m].split(b'\0')[0].decode(errors='ignore')
        if c is None: return o
        v=struct.unpack_from(f'<{m}{c}',s.b,o); return v[0] if m==1 else v
    def all(s,code): return [x for x in s.blk if x[0]==code]
