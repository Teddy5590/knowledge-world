# Turns a render into a picture: python develop.py out/p-main.exr bright out/p-main.png
import sys,json,numpy as np,OpenEXR,math
from PIL import Image
from scipy.ndimage import zoom,gaussian_filter
src,mode,dst=sys.argv[1:4]; J=json.load(open(src+'.json')); day=mode=='bright'
f=OpenEXR.File(src); ch={}
for p in f.parts:
    for n,c in p.channels.items(): ch[n]=np.asarray(c.pixels,np.float32)
rgb=next(v for n,v in ch.items() if 'Combined' in n); rgb=rgb[...,:3] if rgb.ndim==3 else np.stack([ch[[n for n in ch if n.endswith('Combined.'+k)][0]] for k in 'RGB'],-1)
Z=next(v for n,v in ch.items() if n.split('.')[-2:][0] in('Depth','Z') or 'Depth' in n); Z=Z[...,0] if Z.ndim==3 else Z
h,w=Z.shape; sky=Z>79000
# rays in world space
a,p=math.radians(J['head']),math.radians(J['pitch']); F=np.array([math.sin(a)*math.cos(p),math.cos(a)*math.cos(p),math.sin(p)]); Rr=np.array([math.cos(a),-math.sin(a),0]); Up=np.cross(Rr,F); t=math.tan(math.radians(J['fov']/2))
xx,yy=np.meshgrid(np.linspace(-t,t,w),np.linspace(t*h/w,-t*h/w,h)); D=F+xx[...,None]*Rr+yy[...,None]*Up; ln=np.linalg.norm(D,axis=2); el=np.degrees(np.arcsin(D[...,2]/ln)); az=np.degrees(np.arctan2(D[...,0],D[...,1]))
d=np.where(sky,1e6,Z*ln); alt=J['cam'][2]+D[...,2]*np.where(sky,0,Z)
ff=np.clip((D[...,0]*math.sin(a)+D[...,1]*math.cos(a))*np.where(sky,0,Z)-900,0,None); alt=alt+J.get('bend',0)*ff*ff/(ff+500)
def fbm(u,v,seed,oct=6):
    r=np.random.default_rng(seed); o=np.zeros_like(u); amp=1; s=0
    for k in range(oct):
        g=r.random((256,256),np.float32); x,y=u*2**k,v*2**k; i,j=np.floor(x).astype(int),np.floor(y).astype(int); fx,fy=x-i,y-j; fx,fy=fx*fx*(3-2*fx),fy*fy*(3-2*fy); G=lambda a_,b_:g[a_%256,b_%256]
        o+=amp*((G(i,j)*(1-fx)+G(i+1,j)*fx)*(1-fy)+(G(i,j+1)*(1-fx)+G(i+1,j+1)*fx)*fy); s+=amp; amp*=.52
    return o/s
sm=lambda x,a_,b_:(lambda k:k*k*(3-2*k))(np.clip((x-a_)/(b_-a_),0,1))
L=lambda *c:np.array([(v/255/12.92 if v/255<.04045 else ((v/255+.055)/1.055)**2.4) for v in c],np.float32)
# sky
e=np.clip(el,0,40)/26
S=(L(236,226,206)*(1-sm(e,0,.42))[...,None]+L(126,170,214)*sm(e,0,.42)[...,None]) if day else (L(150,166,186)*(1-sm(e,0,.6))[...,None]+L(92,112,142)*sm(e,0,.6)[...,None])
c=fbm(az/9+7,el/2.6+3,4); m=sm(c,.5,.72)*(.9 if day else .55); S=S*(1-m[...,None])+(L(255,246,232) if day else L(166,180,198))[None,None]*m[...,None]*(1.05 if day else .9)
img=rgb*(1.0 if day else 1.0); img=np.where(sky[...,None],0,img)
# air: distance haze, then a layer of low mist that thins with height
hz=1-np.exp(-np.where(sky,0,d)/(15000 if day else 6500)); hc=(L(196,208,220) if day else L(134,154,180))
img=img*(1-hz[...,None])+hc*hz[...,None]*(.95 if day else .8)
n=fbm(az/7+20,el/1.6+9,8); band=sm(alt,380,820)*(1-sm(alt,900,1500))*sm(d,3000,6000)*sm(n,.40,.72)*(.62 if day else .85)
band=gaussian_filter(band,w/70)*np.where(d<2500,0,1); img=img*(1-band[...,None])+(L(250,244,236) if day else L(170,184,204))*band[...,None]
img=np.where(sky[...,None],S,img)
if not day:
    n2=fbm(xx*7+3,yy*16+1,2); low=(1-np.exp(-np.clip(d-250,0,None)/900))*(1-sm(alt,120,330))*(.35+.75*sm(n2,.35,.7))*np.where(sky,0,1); low=np.clip(low,0,.85); img=img*(1-low[...,None])+L(150,168,194)*low[...,None]*.85
# tone
x=np.clip(img*(.92 if day else .95),0,None); y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); y=np.clip(y,0,1); y=np.where(y<.0031308,y*12.92,1.055*y**(1/2.4)-.055)
if day: g=y.mean(2,keepdims=True); y=np.clip(g+(y-g)*1.10,0,1)
else: g=y.mean(2,keepdims=True); y=np.clip((g+(y-g)*.62)*np.array([.93,1.0,1.10])*.96,0,1)
Image.fromarray((y*255+.5).astype(np.uint8)).save(dst,quality=88); print(dst,w,h,'median',np.median(rgb).round(3),'max d',float(Z[~sky].max()))
