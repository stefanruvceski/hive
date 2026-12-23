"""Sculpts the muscles into textures. usage: paint.py SIZE -> detail (nx, ny, cavity, edge), albedo (rgb, fibre), id"""
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
from charts import *; from regions import *
Rz=int(sys.argv[1]);d=np.load(f'bake{Rz}.npz');M,cov=d['M'],d['cov'];k=[str(x) for x in d['keys']];P=M[:,:3].astype(float);N=M[:,3:6].astype(float);N/=np.linalg.norm(N,axis=1,keepdims=True);W={a:M[:,6+i].astype(float) for i,a in enumerate(k)};n=len(P);x,y,z=P.T;ax=abs(x)
c=charts(P,N,W);px=np.sqrt(1.9/ (cov.sum()))  # about the size of a texel in metres
def curve(p,m=10):
    p=np.array(p,float);q=[np.roll(p,-i,0) for i in(-1+0,0,1,2)];q=[np.roll(p,1,0),p,np.roll(p,-1,0),np.roll(p,-2,0)];o=[]
    for t in np.arange(m)/m: o.append(.5*(2*q[1]+(q[2]-q[0])*t+(2*q[0]-5*q[1]+4*q[2]-q[3])*t*t+(3*q[1]-q[0]-3*q[2]+q[3])*t**3))
    return np.stack(o,1).reshape(-1,2)
def sdf(u,v,p):
    a=p;b=np.roll(p,-1,0);best=np.full(len(u),1e9);ins=np.zeros(len(u),bool)
    for (x0,y0),(x1,y1) in zip(a,b):
        ex,ey=x1-x0,y1-y0;t=np.clip(((u-x0)*ex+(v-y0)*ey)/(ex*ex+ey*ey+1e-12),0,1);best=np.minimum(best,(u-x0-t*ex)**2+(v-y0-t*ey)**2)
        cr=(y0>v)!=(y1>v)
        if ey: ins^=cr&(u<x0+(v-y0)*ex/ey)
    return np.where(ins,1,-1)*np.sqrt(best)
trunkw=1-sum(W[a] for a in('arm','fore','hand','thigh','shin','foot','head'));hdw=W['head']
ok={'trunk':(W['arm']<.62)&(W['fore']+W['hand']<.02)&(hdw<.6)&(W['shin']<.02)&(y>.77),'arm':(W['arm']+W['clav']+W['fore']>.25)&(W['hand']<.05)&(y>1.12)&(ax>.10),'fore':(W['fore']+W['arm']>.3)&(W['hand']<.7),'thigh':(W['thigh']+W['shin']+trunkw>.15)&(y<1.02)&(W['hand']+W['fore']<.05),'shin':(W['shin']+W['thigh']+W['foot']>.3)&(y<.62)&(W['hand']+W['fore']<.05)}
f1=np.zeros(n);f2=np.zeros(n);rid=np.full(n,-1);fib=np.zeros(n)
def hash1(i,s): v=np.sin(i*127.1+s*311.7)*43758.5453;return v-np.floor(v)
def noise(q,s): i=np.floor(q);t=q-i;t=t*t*(3-2*t);return hash1(i,s)*(1-t)+hash1(i+1,s)*t
for r,(nm,gr,ch,pts,fd) in enumerate(R):
    if ch=='trunk': u,v=c['phi'],c['y']
    else: v,u=c[ch][0],c[ch][1];u=np.where(u<WRAP[ch],u+360,u)
    su,sv=SCALE[ch],LEN[ch];p=curve(pts)*[su,sv];lo,hi=p.min(0)-.004,p.max(0)+.004;U,Vv=u*su,v*sv
    q=np.where(ok[ch]&(U>lo[0])&(U<hi[0])&(Vv>lo[1])&(Vv<hi[1]))[0]
    if ch=='trunk' and nm=='glute_max': pass
    f=sdf(U[q],Vv[q],p);
    w=f>f1[q];i=q[w];f2[i]=f1[i];f1[i]=f[w];rid[i]=r;o=~w;j=q[o];f2[j]=np.maximum(f2[j],f[o])
    if isinstance(fd,tuple): C0=np.array(fd[1:])*[su,sv];a=np.arctan2(U[i]-C0[0],Vv[i]-C0[1]);L=np.hypot(p[:,0]-C0[0],p[:,1]-C0[1]).max();s=a*L*.8;al=np.hypot(U[i]-C0[0],Vv[i]-C0[1])
    else: a=np.radians(fd);s=U[i]*np.cos(a)-Vv[i]*np.sin(a);al=U[i]*np.sin(a)+Vv[i]*np.cos(a)
    s=s+.0011*np.sin(al*38+r)+.0005*np.sin(al*95+r*2)
    fib[i]=.62*noise(s/.0030,r)+.38*noise(s/.0013+40,r+9)
dd=np.clip(np.minimum(f1,(f1-f2)*.62),0,None)
amp=np.ones(len(R)+1);names=[r[0] for r in R]
for a,b in(('scm',.8),('serr1',.8),('serr2',.8),('serr3',.7),('infra',.8),('rhomb',.6),('erector',1.1),('oblique',.7),('lat',1.0),('glute_med',.6),('tfl',.6),('adductor',.6),('abs4',.8),('pec_up',.7),('pec_low',1.25),('trap_up',.8),('peroneus',.6)): amp[names.index(a)]=b
amp[-1]=0;A=amp[rid]
h=A*(.0017*(1-np.exp(-dd/.0055))+.0052*(1-np.exp(-dd/.020)))
def img(v,fill=0): o=np.full(cov.shape+v.shape[1:],fill,np.float32);o[cov]=v;return o
cw=nd.gaussian_filter(cov.astype(np.float32),1)
def blur(v,sig):
    I=img(v);w=nd.gaussian_filter(cov.astype(np.float32),sig)
    return (nd.gaussian_filter(I,sig)/np.maximum(w,1e-6))[cov]
np.save('vol.npy',np.concatenate([P,(A*(1-np.exp(-dd/.022))*np.clip(dd/.012,0,1))[:,None]],1).astype(np.float32));h=blur(h,.0021/px)
# --- shorts
hemz=.27+.02*np.cos(np.radians(c['thigh'][1]));waist=.985+.012*ss(.02,-.02,z)
leg=(W['thigh']>.5)|(y<.9);sd=np.minimum(waist-y,np.where(leg,(hemz-c['thigh'][0])*.434,1));sd=np.where((W['hand']+W['fore']+W['arm']>.02)|(y<.6),-1,sd)
sh=ss(-.0008,.0008,sd);band=ss(.0,.0012,sd)*(1-ss(.021,.0225,waist-y))*(y>.93);hem=ss(.0,.001,sd)*(1-ss(.009,.0102,sd))*(1-(y>.93))
h2=blur(h,.006/px);h=h*(1-sh)+(h2*.75+.0028)*sh+.0007*band+.0005*hem
stitch=np.exp(-((np.abs(c['thigh'][1]-92))*.0014/.0009)**2)*sh*(y<.95);h-=.0008*stitch
# --- face: soft brows, lips, lash line; the shapes themselves come from the mesh
brow_c=np.interp(ax,[.010,.018,.030,.042,.052,.058],[1.6465,1.6480,1.6503,1.6512,1.6488,1.6462]);bw=np.interp(ax,[.009,.014,.026,.042,.054,.059],[.0012,.0036,.0040,.0032,.0018,.0005])
brow=np.exp(-((y-brow_c)/bw)**4)*(z>.085)*(ax>.009)*(ax<.060)*(hdw>.4)*np.interp(ax,[.009,.018,.045,.059],[.35,1,1,.5])
lx=np.clip(ax/.0265,0,1);mid=1.5600+.0008*lx**2;up=mid+.0068*(1-lx**2.0)**.8-.0011*np.exp(-(ax/.0035)**2);lo_=mid-.0088*(1-lx**2.2)**.8
lip=ss(-.0012,.0012,np.minimum(up-y,y-lo_))*(ax<.0265)*(z>.09)*(hdw>.4)
rng=np.random.default_rng(3);streak=noise((ax*.9+y*.45)/.0009,3)
# --- colour
skin=np.array([.860,.705,.615]);col=np.tile(skin,(n,1));mix=lambda c_,w:col.__iadd__((np.array(c_)-col)*(w[:,None]))
mot=nd.gaussian_filter(rng.standard_normal(cov.shape).astype(np.float32),.004/px)[cov];mot/=mot.std();col*=(1+.010*mot)[:,None]
mix([.84,.62,.53],.25*ss(.5,.9,W['hand']))
warm=np.exp(-((ax-.044)/.020)**2-((y-1.600)/.018)**2)*(z>.05)*(hdw>.5)+.9*np.exp(-(ax/.014)**2-((y-1.594)/.010)**2)*(z>.13)+.8*(ax>.0755)*(hdw>.5)*(y>1.58)*(y<1.65);mix([.86,.585,.50],np.clip(.26*warm,0,1))
mix([.74,.475,.430],.58*lip);mix([.52,.30,.27],.55*np.exp(-((y-mid)/.0011)**2)*(ax<.0255)*(z>.09)*(hdw>.4))
jaw=(hdw>.4)*ss(1.585,1.560,y-.32*np.clip(ax-.02,0,1))*ss(.0,.05,z)*(1-lip)*(y>1.515);mix([.68,.565,.505],.22*jaw)
hairnoise=noise(ax/.0011+y/.004,3)*.6+.4*noise(ax/.0005-y/.0022,8);mix([.250,.175,.135],np.clip(brow*(.62+.38*hairnoise),0,1)*.82)
er=np.sqrt(((ax-.0325)/.0172)**2+((y-1.6340)/.0052)**2);lash=np.exp(-((er-1.0)/.17)**2)*(z>.09)*(hdw>.5);mix([.25,.165,.135],np.clip(lash*np.where(y>1.634,.75,.18),0,1));mix([.80,.61,.53],.35*np.exp(-((er-1.35)/.3)**2)*(z>.09)*(hdw>.5))
# hair: a short crop, thick on top and fading out over the ears and neck
th=np.degrees(np.arctan2(ax,z-.03));hl=np.interp(th,[0,18,34,46,56,66,76,84,96,108,120,150,180],[1.6930,1.6950,1.6925,1.6880,1.6720,1.6500,1.6300,1.6440,1.6350,1.6150,1.6000,1.5800,1.5750])
edge_n=.0050*(noise(th*.7,5)-.5)+.0025*(noise(th*2.3,6)-.5);sk=(hdw+W['neck']>.5)*(1-ss(.0755,.0785,ax)*(y<1.662)*(y>1.57)*(th<100))
grow_=ss(-.004,.012,y-hl+edge_n)*sk;top_=ss(1.652,1.700,y+.10*np.clip(-z+.02,0,1)*0);full=grow_*(.42+.58*top_)
ang=np.arctan2(x,z+.035);fl=.62*noise(ang*46+7*noise(y/.030,2)+3*noise(np.hypot(x,z+.035)/.02,4),11)+.38*noise(ang*120+z/.004,12);fl2=noise(x/.0016+5*noise(z/.022,3),13)*.6+.4*noise(x/.0007+z/.02,14);fl=np.where(y>1.700,ss(1.700,1.722,y)*fl2+(1-ss(1.700,1.722,y))*fl,fl)
hcol=np.array([.205,.140,.105])*(.62+.85*fl)[:,None];col[:]=col*(1-full[:,None]*.96)+hcol*full[:,None]*.96
np.save('hair.npy',np.concatenate([P,(grow_*(.0012+.0078*top_))[:,None]],1).astype(np.float32));h+=full*(.0009*(fl-.5))*2
cav=np.clip((blur(h,.0055/px)-h)/.0011,-1,1);cv=np.clip(.5-.5*cav,0,1)   # >.5 raised, <.5 in a groove
col*=(1-.16*np.clip(cav,0,1)+.03*np.clip(-cav,0,1))[:,None]
fab=np.array([.115,.150,.235]);wv=.5+.5*np.sin((c['phi']*.00235*(y>.9)+np.where(y>.9,0,c['thigh'][1]*.0014))/.0011*np.pi)*np.sin(y/.0011*np.pi)
fcol=np.tile(fab,(n,1))*(1+.10*(wv-.5))[:,None]*(1-.35*np.clip(cav,0,1))[:,None];fcol[band>.5]=np.array([.075,.10,.165]);fcol*=(1-.35*stitch)[:,None]
col=col*(1-sh[:,None])+fcol*sh[:,None]
# --- ambient occlusion from the resting pose
def ao(dirs=72,res=220):
    g=(np.arange(dirs)+.5)/dirs;zc=1-2*g;ph=np.pi*(1+5**.5)*np.arange(dirs);D_=np.stack([np.sqrt(1-zc**2)*np.cos(ph),zc,np.sqrt(1-zc**2)*np.sin(ph)],1);s=np.random.default_rng(1).permutation(n)[:min(n,700000)];num=np.zeros(n);den=np.zeros(n)
    for D in D_:
        a=np.cross(D,[.3,.9,.2]);a/=np.linalg.norm(a);b=np.cross(D,a);U=((P@a+1.1)/2.2*res*1.0).astype(int);V=((P@b+0.3+1.1)/3.2*res*1.45).astype(int);I=np.clip(U,0,res-1)*600+np.clip(V,0,599);dep=P@D;zb=np.full(res*600,-9.);np.maximum.at(zb,I[s],dep[s]);w=np.clip(N@D,0,None);num+=w*np.clip(1-(zb[I]-dep-.02)/.02,0,1);den+=w
    return num/np.maximum(den,1e-6)
o=blur(ao(),.010/px);o=np.clip(o,0,1);col*=(.52+.48*ss(.10,.80,o))[:,None]
# --- normals in the UV frame
H=img(h);Pm=img(P);
idx=nd.distance_transform_edt(~cov,return_distances=False,return_indices=True)
H=H[idx[0],idx[1]];Hx=(np.roll(H,-1,1)-np.roll(H,1,1))/2;Hy=(np.roll(H,-1,0)-np.roll(H,1,0))/2
sx=np.roll(cov,-1,1)&np.roll(cov,1,1);sy=np.roll(cov,-1,0)&np.roll(cov,1,0);Tx=np.linalg.norm(np.roll(Pm,-1,1)-np.roll(Pm,1,1),axis=2)/2;Ty=np.linalg.norm(np.roll(Pm,-1,0)-np.roll(Pm,1,0),axis=2)/2
good=cov&sx&sy&(Tx<.01)&(Ty<.01)&(Tx>1e-6)&(Ty>1e-6);gx=np.where(good,-Hx/np.maximum(Tx,1e-6),0);gy=np.where(good,-Hy/np.maximum(Ty,1e-6),0)
l=np.sqrt(gx**2+gy**2+1);nx,ny=gx/l,gy/l;print('steepest',np.percentile(np.hypot(nx,ny)[cov],[50,95,99.5]).round(3))
fillp=lambda I:I[idx[0],idx[1]]
edge=ss(.0002,.0020,dd)
det=np.stack([np.clip(nx*.5+.5,0,1),np.clip(ny*.5+.5,0,1),img(cv)],2);alb=np.clip(img(col),0,1);lines=np.stack([img(fib),img(edge),img(fib)*0],2)
sv=lambda a,f:Image.fromarray((fillp(a)[::-1]*255+.5).astype('u1')).save('out/'+f,**({'quality':80 if 'lines' in f else 92,'subsampling':0,'optimize':True} if f.endswith('.jpg') else {}))
sv(det,'relief.jpg');sv(alb,'skin.jpg');sv(lines,'muscle-lines.jpg');gr=[];[gr.append(r[1]) for r in R if r[1] not in gr];g=np.array([gr.index(r[1])+1 for r in R]+[0]);sv(img(g[rid].astype(np.float32))/255,'muscles.png');sv(img(sh),'cloth.png')
import json;json.dump(gr,open('groups.json','w'));print(gr)
