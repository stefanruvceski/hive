"""Chart coordinates of a point on the resting body: limbs as (angle, t), trunk as (arc from the front midline, height)."""
import json,numpy as np
J={k:np.array(v) for k,v in json.load(open('raw.json')).items()}
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x)-a)/(b-a),0,1))
G={'arm':['arm','armT'],'fore':['fore','foreT'],'hand':['hand']+[f'f{i}{j}' for i in range(1,6) for j in(1,2,3)],'thigh':['thigh','thighT'],'shin':['shin'],'foot':['foot','toe'],'clav':['clav','scap']}
def groups(WM,B):
    o={k:sum(WM[:,B.index(b+s)] for b in v for s in'LR') for k,v in G.items()};o['head']=WM[:,B.index('head')];o['neck']=WM[:,B.index('neck')]
    return o
def limb(P,a,b,front):
    n=len(P);t=np.zeros(n);an=np.zeros(n);r=np.zeros(n);x=P[:,0]
    for s in'LR':
        o=J[a+s];d=J[b+s]-o;l=np.linalg.norm(d);d=d/l;f=front(s);f=f-d*(f@d);f/=np.linalg.norm(f);g=np.cross(d,f)*(-1 if s=='L' else 1)
        q=(x>=0)==(s=='L');v=P[q]-o;t[q]=v@d/l;an[q]=np.degrees(np.arctan2(v@g,v@f));r[q]=np.hypot(v@g,v@f)
    return t,an,r,l
def charts(P,N,W):
    """angles: 0 = front (biceps side for the arm), + = outer side"""
    c={}
    c['arm']=limb(P,'arm','fore',lambda s:J['hand'+s]-J['fore'+s])
    c['fore']=limb(P,'fore','hand',lambda s:np.array([0,1.,0]))
    c['thigh']=limb(P,'thigh','shin',lambda s:np.array([0,0,1.]))
    c['shin']=limb(P,'shin','foot',lambda s:np.array([0,0,1.]))
    c['ax']=np.abs(P[:,0]);c['y']=P[:,1];c['phi']=np.degrees(np.arctan2(c['ax'],P[:,2]-.005));return c
