"""Builds the Hive figure from MakeHuman's CC0 base mesh: morph, coarse rig, featureless head, shorts, muscle masks."""
import json,sys,numpy as np
import os
D=os.environ['MAKEHUMAN_DATA'].rstrip('/')+'/'  # makehuman/data of a clone
OUT=sys.argv[1]
V=[];UV=[];faces={};g=None
for l in open(D+'3dobjs/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]
    elif l.startswith('vt '): UV.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('f '): faces.setdefault(g,[]).append([int(p.split('/')[0])-1 for p in l.split()[1:]]);faces.setdefault(g+'|t',[]).append([int(p.split('/')[1])-1 for p in l.split()[1:]])
V=np.array(V)
def tgt(p,w):
    global V
    for l in open(D+'targets/'+p):
        if l[0]=='#' or not l.strip(): continue
        i,x,y,z=l.split(); V[int(i)]+=w*np.array([float(x),float(y),float(z)])
tgt('macrodetails/universal-male-young-maxmuscle-averageweight.target',1.0)
tgt('macrodetails/universal-male-young-averagemuscle-averageweight.target',.0)
tgt('macrodetails/caucasian-male-young.target',.62)
tgt('macrodetails/asian-male-young.target',.16)
tgt('macrodetails/african-male-young.target',.22)
tgt('mouth/mouth-angles-up.target',.30)
import os
for p,w in(('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions.target',1),):
    if os.path.exists(D+'targets/'+p): tgt(p,w)
    else: print('missing',p)
rig=json.load(open(D+'rigs/default.mhskel'));W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
J=lambda n:V[rig['joints'][n]].mean(0)
H=lambda b:J(rig['bones'][b]['head']);T=lambda b:J(rig['bones'][b]['tail'])
# --- coarse bones
B=['pelvis','spine','chest','neck','head']
for s in'LR':
    B+=[x+s for x in('clav','scap','arm','armT','fore','foreT','hand','thigh','thighT','shin','foot','toe')]
    B+=[f'f{i}{j}{s}' for i in range(1,6) for j in range(1,4)]
bi={b:i for i,b in enumerate(B)}
def coarse(n):
    s=n[-1] if n[-2:] in('.L','.R') else ''; b=n[:-2] if s else n
    if b=='root' or b=='pelvis': return'pelvis'
    if b in('spine05','spine04'): return'spine' if b=='spine04' else'pelvis'
    if b in('spine03',): return'spine'
    if b in('spine02','spine01','breast'): return'chest'
    if b in('neck01','neck02'): return'neck'
    if b=='clavicle': return'clav'+s
    if b=='shoulder01': return'scap'+s
    if b=='upperarm01': return'arm'+s
    if b=='upperarm02': return'armT'+s
    if b=='lowerarm01': return'fore'+s
    if b=='lowerarm02': return'foreT'+s
    if b=='wrist' or b.startswith('metacarpal'): return'hand'+s
    if b.startswith('finger'): i,j=b[6:].split('-'); return f'f{i}{j}{s}'
    if b=='upperleg01': return'thigh'+s
    if b=='upperleg02': return'thighT'+s
    if b.startswith('lowerleg'): return'shin'+s
    if b=='foot': return'foot'+s
    if b.startswith('toe'): return'toe'+s
    return'head'
WM=np.zeros((len(V),len(B)))
for b,l in W.items():
    c=bi[coarse(b)]
    for i,w in l: WM[int(i),c]+=w
F=np.array(faces['body']); print('quads',len(F))
# --- drop inner mouth/eye pockets: keep the largest connected set after removing them later (inspect first)
used=np.unique(F); 
nb=[set() for _ in range(len(V))]
for q in F:
    for a in range(4): nb[q[a]].add(q[(a+1)%4]); nb[q[(a+1)%4]].add(q[a])
# units: MakeHuman decimetres -> metres; feet on ground
foot=V[used][:,1].min()
def fix(p): return (np.asarray(p)-[0,foot,0])*.1
joints={}
def setj(n,p): joints[n]=fix(p)
setj('pelvis',H('root'));setj('spine',H('spine04'));setj('chest',H('spine02'));setj('neck',H('neck01'));setj('head',H('neck03'));setj('headTop',T('head'))
for s in'LR':
    for c,b in(('clav','clavicle'),('scap','shoulder01'),('arm','upperarm01'),('armT','upperarm02'),('thighT','upperleg02'),('fore','lowerarm01'),('foreT','lowerarm02'),('hand','wrist'),('thigh','upperleg01'),('shin','lowerleg01'),('foot','foot')): setj(c+s,H(f'{b}.{s}'))
    setj('toe'+s,H(f'toe2-1.{s}') if f'toe2-1.{s}' in rig['bones'] else T(f'foot.{s}'))
    for i in range(1,6):
        for j in range(1,4): setj(f'f{i}{j}{s}',H(f'finger{i}-{j}.{s}'))
        setj(f'f{i}4{s}',T(f'finger{i}-3.{s}'))
P=fix(V)
for s_,g_ in(('L','helper-l-eye'),('R','helper-r-eye')):
    q=P[np.unique(np.array(faces[g_]))];joints['eye'+s_]=(q.min(0)+q.max(0))/2;joints['eyeR'+s_]=np.array([(q.max(0)-q.min(0)).max()/2]*3)
np.savez(OUT,P=P,F=F,UV=np.array(UV),FT=np.array(faces['body|t']),WM=WM,B=np.array(B)); json.dump({k:v.round(5).tolist() for k,v in joints.items()},open(OUT.replace('.npz','.json'),'w'))
print('height',P[used][:,1].max(),'verts',len(used)); print({k:v.round(3).tolist() for k,v in joints.items() if k[0]!='f' or k[:2]in('fo',)})
