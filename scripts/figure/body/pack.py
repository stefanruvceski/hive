"""geo.npz -> body.json for the page (positions, normals, uvs, weights; textures stay images)"""
import sys,json,base64,numpy as np
d=np.load('geo.npz');P,F,FT,UV,WM=d['P'],d['F'],d['FT'],d['UV'],d['WM'];B=[str(b) for b in d['B']];J=json.load(open('raw.json'))
fn=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]);N=np.zeros_like(P)
for k in range(4): np.add.at(N,F[:,k],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)
fn=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]);N=np.zeros_like(P)
for k in range(4): np.add.at(N,F[:,k],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)
uq,inv=np.unique(np.stack([F.ravel(),FT.ravel()],1),axis=0,return_inverse=True);q=inv.reshape(-1,4);a=uq[:,0];n=len(uq)
t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]);k=np.argsort(-WM,1)[:,:4];w=np.take_along_axis(WM,k,1);w/=w.sum(1,keepdims=True);wq=np.round(w*255).astype(int);wq[:,0]+=255-wq.sum(1)

# muscle volume into the mesh itself, so the silhouette carries it too
from scipy.spatial import cKDTree
import scipy.sparse as sp
v=np.load('vol.npy');v=v[::3];dist,i=cKDTree(v[:,:3]).query(P,k=12);vol=v[i,3].mean(1);n0=len(P)
E=np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2);E=np.concatenate([E,E[:,::-1]]);A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n0,n0)).tocsr();A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
for _ in range(3): vol=.5*vol+.5*(A@vol)
g={b:WM[:,B.index(b+'L')]+WM[:,B.index(b+'R')] for b in('arm','armT','clav','thigh','thighT','fore','foreT')};up=np.clip(g['arm']+g['armT']+g['clav'],0,1)
P=P+N*(vol*(.0045+.0065*up+.003*np.clip(WM[:,B.index('chest')],0,1)+.002*(g['fore']+g['foreT'])))[:,None]
hv=np.load('hair.npy');hv=hv[hv[:,1]>1.5];dist,i=cKDTree(hv[:,:3]).query(P,k=10);hr=np.where(dist[:,0]<.02,hv[i,3].mean(1),0);hr=.5*hr+.5*(A@hr);P=P+N*hr[:,None]
# half-way bones: skin between two bones follows a joint that turns half as far, so shoulders, hips, elbows and knees keep their volume
sm=np.zeros(n0)
for b_ in('scap','arm','clav','thigh','pelvis'):
    for s in(['L','R'] if b_!='pelvis' else ['']): sm=np.maximum(sm,np.clip(WM[:,B.index(b_+s)]*(1-WM[:,B.index(b_+s)])*4,0,1))
for _ in range(4): WM=WM+.5*sm[:,None]*(A@WM-WM)
WM=np.clip(WM,0,None);WM/=WM.sum(1,keepdims=True)
for h_,par,ch_ in(('delt',('scap','clav','chest'),'arm'),('elb',('armT',),'fore'),('hipj',('pelvis',),'thigh'),('kn',('thighT',),'shin')):
    for s in'LR':
        c_=B.index(ch_+s);H_=np.zeros(n0)
        for q_ in par:
            i=B.index(q_+(s if q_ not in('chest','pelvis') else ''));m_=np.minimum(WM[:,i],WM[:,c_]);WM[:,i]-=m_;WM[:,c_]-=m_;H_+=2*m_
        WM=np.concatenate([WM,H_[:,None]],1);B.append(h_+s);J[h_+s]=J[{'delt':'arm','elb':'fore','hipj':'thigh','kn':'shin'}[h_]+s]
lo,hi=P.min(0),P.max(0);b=lambda v,ty:base64.b64encode(np.ascontiguousarray(v).astype(ty).tobytes()).decode()
o={'count':n,'low':lo.round(5).tolist(),'high':hi.round(5).tolist(),'bones':B,'joints':{x:np.round(v,4).tolist() for x,v in J.items()},'muscles':json.load(open('groups.json')),'positions':b(np.round((P[a]-lo)/(hi-lo)*65535),'<u2'),'normals':b(np.round(N[a]*127),'i1'),'uvs':b(np.round(np.clip(UV[uq[:,1]],0,1)*65535),'<u2'),'faces':b(t,'<u2'),'skinIndices':b(k[a],'u1'),'skinWeights':b(wq[a],'u1')}
json.dump(o,open('out/body.json','w'),separators=(',',':'));print(n,len(json.dumps(o))//1024,'KB')
