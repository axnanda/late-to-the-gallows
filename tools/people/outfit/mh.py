from lib import *
def mhload(targets):
    V=[];F=[];FT=[];UV=[];grp='';G=[]
    for l in open(DL+'/mh/base.obj'):
        t=l.split()
        if not t: continue
        if t[0]=='v': V.append([float(x) for x in t[1:4]])
        elif t[0]=='vt': UV.append([float(x) for x in t[1:3]])
        elif t[0]=='g': grp=t[1]
        elif t[0]=='f': p=[x.split('/') for x in t[1:]]; F.append([int(x[0])-1 for x in p]); FT.append([int(x[1])-1 for x in p]); G.append(grp)
    V=np.array(V); 
    for n,k in targets:
        for l in open(f'{DL}/mh/{n}.target'):
            t=l.split()
            if len(t)==4 and t[0]!='#': V[int(t[0])]+=k*np.array([float(x) for x in t[1:]])
    s=json.load(open(DL+'/mh/default.mhskel')); J={k:V[i].mean(0) for k,i in s['joints'].items()}; w=json.load(open(DL+'/mh/default_weights.mhw'))['weights']
    c=lambda a:np.stack([-a[...,0],a[...,2],a[...,1]],-1)*.1     # dm, y up, faces +z -> blender metres facing +Y ; his right is -x in MH
    return c(V),F,FT,np.array(UV),np.array(G),{k:c(v) for k,v in J.items()},w,s
