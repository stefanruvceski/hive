"""Step 2: statue head (closed eyes and mouth), plain chest and groin, one mesh with UVs. raw.npz -> geo.npz"""
import json,sys,numpy as np
import scipy.sparse as sp, scipy.sparse.linalg as sl
from scipy.sparse.csgraph import connected_components
d=np.load('raw.npz');B=[str(b) for b in d['B']];J={k:np.array(v) for k,v in json.load(open('raw.json')).items()}
F=d['F'];u=np.unique(F);m=-np.ones(len(d['P']),int);m[u]=np.arange(len(u));P=d['P'][u].copy();F=m[F];WM=d['WM'][u];n=len(P);O=P.copy()
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x)-a)/(b-a),0,1))
E=np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2);E=np.concatenate([E,E[:,::-1]]);E=np.unique(E,axis=0)
A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n)).tocsr();A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A;L=sp.eye(n).tocsr()-A
def grow(s):
    e=E[~s[E].any(1)];_,c=connected_components(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False);return s|(c!=np.bincount(c[~s]).argmax())
def fair(s,o=1):
    Q=L if o==1 else (L@L).tocsr();i=np.where(s)[0];k=np.where(~s)[0];P[i]=sl.splu(Q[i][:,i].tocsc()).solve(-(Q[i][:,k]@P[k]))
def relax(s,it,w=.5):
    w=w*np.asarray(s,float)[:,None]
    for _ in range(it): P[:]=P+w*(A@P-P)
def ell(c,r): return (((P-c)/r)**2).sum(1)<1
hd=WM[:,B.index('head')]>.5;ax=abs(P[:,0])
face=hd&(P[:,2]>.055)&~(ell((.033,1.647,.13),(.03,.018,.06))|ell((-.033,1.647,.13),(.03,.018,.06)))
for c in((.1,1.285,.13),(-.1,1.285,.13)): fair(np.linalg.norm((P-c)*[1,1,.4],axis=1)<.032,2)
fair(np.linalg.norm((P-[0,1.04,.12])*[1,1,.4],axis=1)<.016,2)
fair((ax<.055)&(P[:,1]>.78)&(P[:,1]<.95)&(P[:,2]>-.02),2)
top=hd&(P[:,1]>1.69);relax(top,3)
# lids at rest, not wide open
for sg in(1,-1):
    w=np.exp(-(((P-[sg*.0325,1.6395,.142])/[.019,.0036,.014])**2).sum(1))*hd;P+=w[:,None]*[0,-.0020,.0004]
np.savez('geo.npz',P=P,F=F,FT=d['FT'],UV=d['UV'],WM=WM,B=np.array(B));print(n,P[:,1].max())
