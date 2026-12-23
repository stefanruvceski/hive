"""Rasterises the body into its UV layout: position, normal, weight groups per texel. usage: bake.py SIZE"""
import sys,numpy as np
from charts import groups
R=int(sys.argv[1]);d=np.load('geo.npz');P,F,FT,UV,WM=d['P'],d['F'],d['FT'],d['UV'],d['WM'];B=[str(b) for b in d['B']]
fn=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]);N=np.zeros_like(P)
for k in range(4): np.add.at(N,F[:,k],fn)
N/=np.linalg.norm(N,axis=1,keepdims=True)
g=groups(WM,B);keys=list(g);A=np.concatenate([P,N]+[g[k][:,None] for k in keys],1).astype(np.float32)
out=np.zeros((R,R,A.shape[1]),np.float32);cov=np.zeros((R,R),bool);uv=UV*R
for a,b,c in((0,1,2),(0,2,3)):
    for q,qt in zip(F[:,[a,b,c]],FT[:,[a,b,c]]):
        p=uv[qt];lo=np.floor(p.min(0)-1.5).astype(int);hi=np.ceil(p.max(0)+1.5).astype(int);lo=np.maximum(lo,0);hi=np.minimum(hi,R)
        det=(p[1,0]-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(p[1,1]-p[0,1])
        if abs(det)<1e-9 or (hi<=lo).any(): continue
        X,Y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
        w1=((X-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(Y-p[0,1]))/det;w2=((p[1,0]-p[0,0])*(Y-p[0,1])-(X-p[0,0])*(p[1,1]-p[0,1]))/det;w0=1-w1-w2
        i=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4)
        if not i.any(): continue
        yy=(Y[i]-.5).astype(int);xx=(X[i]-.5).astype(int);out[yy,xx]=w0[i,None]*A[q[0]]+w1[i,None]*A[q[1]]+w2[i,None]*A[q[2]];cov[yy,xx]=1
np.savez(f'bake{R}.npz',M=out[cov],cov=cov,keys=np.array(keys));print(R,'coverage',cov.mean().round(3))
