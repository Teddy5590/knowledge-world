# Builds and renders one campus.  python scene.py main bright 1760 64 out.exr
import sys,time
from solid import *
import bpy,mathutils
from shapely.ops import unary_union
from ground import C,CAMPUS,WIDE
name,mode,W,SPP,OUT=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]; t0=time.time()
VIEW={ # heading looked at (compass degrees), camera distance from the target, height above it, target, field of view
 'main':dict(head=300,dist=455,up=265,at=(1425,-325),fov=62,pitch=20,sun=88,bend=9),
 'jieren':dict(head=318,dist=385,up=185,at=(-315,318),fov=60,pitch=17,sun=86,bend=5),
 'jianguo':dict(head=286,dist=400,up=150,at=(-1150,70),fov=60,pitch=13,sun=52)}[name]
cx,cy=C[name]; half=470; gz=lambda x,y:float(height(x,y)[0]); rng=np.random.default_rng(3)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
B=layer('building'); U=layer('land_use'); LAND=layer('land'); S=layer('segment')
h=math.radians(VIEW['head']); fwd=(math.sin(h),math.cos(h)); tx,ty=VIEW['at']; cam=(tx-fwd[0]*VIEW['dist'],ty-fwd[1]*VIEW['dist'],gz(tx,ty)+VIEW['up'])
# The backdrop beyond 900 m is tilted down a little, so the real mountains stay in the frame of a high camera. Positions on the map do not change.
true_height=height; BEND=math.tan(math.radians(VIEW.get('bend',0)))
def drop(x,y): f=(np.atleast_1d(x)-cam[0])*fwd[0]+(np.atleast_1d(y)-cam[1])*fwd[1]; f=np.clip(f-900,0,None); return BEND*f*f/(f+500)
def height(x,y,z=13): return true_height(x,y,z)-drop(x,y)
# ---------- materials ----------
def mat(nm,rgb,rough=.8,metal=0,emit=0,noise=0,scale=.3,bump=0,var=0,trans=0):
    m=bpy.data.materials.new(nm); m.use_nodes=True; N=m.node_tree.nodes; K=m.node_tree.links; b=N['Principled BSDF']; lin=[(c/255/12.92 if c/255<.04045 else ((c/255+.055)/1.055)**2.4) for c in rgb]+[1]
    b.inputs['Base Color'].default_value=lin; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(1,.62,.25,1); b.inputs['Emission Strength'].default_value=emit
    if noise or bump:
        g=N.new('ShaderNodeNewGeometry'); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=6; K.new(g.outputs['Position'],n.inputs['Vector'])
        if noise:
            r=N.new('ShaderNodeMapRange'); r.inputs[1].default_value=.3; r.inputs[2].default_value=.7; r.inputs[3].default_value=1-noise; r.inputs[4].default_value=1+noise*.6
            x=N.new('ShaderNodeVectorMath'); x.operation='SCALE'; x.inputs[0].default_value=lin[:3]; K.new(n.outputs[0],r.inputs[0]); K.new(r.outputs[0],x.inputs['Scale']); K.new(x.outputs[0],b.inputs['Base Color'])
        if bump: u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.4; K.new(n.outputs[0],u.inputs['Height']); K.new(u.outputs[0],b.inputs['Normal'])
    if var:
        o=N.new('ShaderNodeObjectInfo'); hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Color'].default_value=lin; a=N.new('ShaderNodeMapRange'); a.inputs[3].default_value=.5-var*.12; a.inputs[4].default_value=.5+var*.06; v=N.new('ShaderNodeMapRange'); v.inputs[3].default_value=1-var*.6; v.inputs[4].default_value=1+var*.6
        w=N.new('ShaderNodeMath'); w.operation='FRACT'; w2=N.new('ShaderNodeMath'); w2.operation='MULTIPLY'; w2.inputs[1].default_value=17.3; K.new(o.outputs['Random'],a.inputs[0]); K.new(o.outputs['Random'],w2.inputs[0]); K.new(w2.outputs[0],w.inputs[0]); K.new(w.outputs[0],v.inputs[0]); K.new(a.outputs[0],hs.inputs['Hue']); K.new(v.outputs[0],hs.inputs['Value']); K.new(hs.outputs[0],b.inputs['Base Color'])
        if trans: b.inputs['Subsurface Weight'].default_value=0; t=N.new('ShaderNodeBsdfTranslucent'); K.new(hs.outputs[0],t.inputs['Color']); mx=N.new('ShaderNodeMixShader'); mx.inputs[0].default_value=trans; K.new(b.outputs[0],mx.inputs[1]); K.new(t.outputs[0],mx.inputs[2]); K.new(mx.outputs[0],N['Material Output'].inputs['Surface'])
    return m
day=mode=='bright'
MM={'wall':mat('wall',(208,208,202),.75,noise=.13,scale=.12),'wall2':mat('wall2',(158,158,155),.85,noise=.16,scale=.2),'trim':mat('trim',(188,188,182),.8),'glass':mat('glass',(44,58,66),.12,metal=.35),'lit':mat('lit',(120,92,60),.3,emit=3.2 if day else 0),
 'roof':mat('roof',(178,175,173),.5,noise=.16,scale=.1),'roofdark':mat('roofdark',(98,101,104),.6,noise=.16,scale=.2),'flat':mat('flat',(142,142,134),.95,noise=.34,scale=.09),'grass':mat('grass',(98,132,62),.95,noise=.25,scale=.12,bump=.5),'dark':mat('dark',(92,88,82),.8),'red':mat('red',(150,92,72),.8,noise=.1),'metal':mat('metal',(188,190,192),.35,metal=.6)}
def add(M,nm,mats=None):
    me=bpy.data.meshes.new(nm); me.from_pydata(M.v,[],M.f); me.materials.clear()
    for k in (mats or [MM[x] for x in MATS]): me.materials.append(k)
    me.polygons.foreach_set('material_index',M.m); me.update(); o=bpy.data.objects.new(nm,me); col.objects.link(o); return o
# ---------- ground ----------
def surface(xs,ys,z,nm):
    X,Y=np.meshgrid(xs,ys); Z=z(X.ravel(),Y.ravel()); nx,ny=len(xs),len(ys); v=np.c_[X.ravel(),Y.ravel(),Z]; i=np.arange(nx*ny).reshape(ny,nx); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(nm); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,4)); me.polygons.foreach_set('use_smooth',np.ones(len(f),bool)); me.update(); o=bpy.data.objects.new(nm,me); col.objects.link(o); return o
near=surface(np.arange(cx-5180,cx+5181,14),np.arange(cy-5180,cy+5181,14),lambda x,y:height(x,y),'near')
gm=bpy.data.materials.new('ground'); gm.use_nodes=True; N=gm.node_tree.nodes; K=gm.node_tree.links; pb=N['Principled BSDF']; pb.inputs['Roughness'].default_value=.92; pb.inputs['Specular IOR Level'].default_value=.2; geo=N.new('ShaderNodeNewGeometry')
def tex(i,hf):
    mp=N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value=(.5-cx/(2*hf),.5-cy/(2*hf),0); mp.inputs['Scale'].default_value=(1/(2*hf),1/(2*hf),0); K.new(geo.outputs['Position'],mp.inputs[0]); im=N.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(f'{HERE}/tex-{name}-{i}.png'); im.extension='CLIP'; K.new(mp.outputs[0],im.inputs[0]); return im
a,b=tex(1,470),tex(2,5200); mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; K.new(a.outputs['Alpha'],mx.inputs[0]); K.new(b.outputs['Color'],mx.inputs[6]); K.new(a.outputs['Color'],mx.inputs[7]); K.new(mx.outputs[2],pb.inputs['Base Color'])
nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.8; nz.inputs['Detail'].default_value=5; K.new(geo.outputs['Position'],nz.inputs[0]); bm=N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value=.35; bm.inputs['Distance'].default_value=.3; K.new(nz.outputs[0],bm.inputs['Height']); K.new(bm.outputs[0],pb.inputs['Normal']); near.data.materials.append(gm)
def farz(x,y):
    z=height(x,y,11); d=np.maximum(abs(x-cx),abs(y-cy)); return np.where(d<5100,height(x,y)-40,np.where(d<5400,z-15,z))
far=surface(np.arange(cx-42000,cx+9000,75),np.arange(cy-20000,cy+38000,75),farz,'far')
fm=bpy.data.materials.new('forest'); fm.use_nodes=True; N=fm.node_tree.nodes; K=fm.node_tree.links; pb=N['Principled BSDF']; pb.inputs['Roughness'].default_value=1; pb.inputs['Specular IOR Level'].default_value=0; geo=N.new('ShaderNodeNewGeometry'); n1=N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=.006; n1.inputs['Detail'].default_value=12; n1.inputs['Roughness'].default_value=.7; K.new(geo.outputs['Position'],n1.inputs[0]); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.36; r.color_ramp.elements[1].position=.66; r.color_ramp.elements[0].color=(.022,.048,.016,1); r.color_ramp.elements[1].color=(.075,.125,.038,1); K.new(n1.outputs[0],r.inputs[0]); K.new(r.outputs[0],pb.inputs['Base Color']); bm=N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value=1; bm.inputs['Distance'].default_value=60; K.new(n1.outputs[0],bm.inputs['Height']); K.new(bm.outputs[0],pb.inputs['Normal']); far.data.materials.append(fm)
print('ground',round(time.time()-t0)); 
# ---------- buildings ----------
M=Mesh(); done=set(); PLACE={}
def find(nm,near_=None,rad=700):
    c=Point(cx,cy); r=[(g,i) for i,(g,s,k,n,p) in enumerate(B) if n==nm and g.centroid.distance(c)<rad]; assert r,nm; done.update(i for _,i in r); return r[0][0]
def put(nm,floors,fh,st,**k): g=find(nm); q=g.centroid; z=gz(q.x,q.y); block(M,g,z,floors,fh,st,**k); return g,z
exec(open(f'{HERE}/campus_{name}.py').read())
CARS=[]; ang=lambda g:max((math.dist(a,b),math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))) for a,b in zip(g.exterior.coords,g.exterior.coords[1:]))[1]
TOWN=Mesh(); TINT=[]; cv=Point(cam[0],cam[1])
def seen(x,y,m=1.25):
    dx,dy=x-cam[0],y-cam[1]; f=dx*fwd[0]+dy*fwd[1]; s=dx*fwd[1]-dy*fwd[0]; return f>-30 and abs(s)<max(60,f*math.tan(math.radians(VIEW['fov']/2))*m)
KINDS=[Mesh() for _ in range(5)]
for i,(g,s,k,n,p) in enumerate(B):
    if i in done or g.geom_type!='Polygon': continue
    q=g.centroid
    if not seen(q.x,q.y) or max(abs(q.x-cx),abs(q.y-cy))>4900: continue
    d=cv.distance(q); z=gz(q.x,q.y); fl=int(p.get('num_floors') or (R.choice([2,3,3,4,5]) if 45<g.area<400 else R.choice([1,1,2]) if g.area<=45 else R.choice([3,4,5]) if g.area<1500 else 4)); T=KINDS[int(R.choice(5,p=[.4,.22,.18,.1,.1]))]
    if g.area>1500: T=KINDS[0]
    g=g.simplify(.5)
    if d<1100: block(T,g,z,fl,3.3,dict(bay=3.6,w=1.8,sill=1,h=1.4,deep=.2),roof='none',lit=.12)
    else: prism(T,g,z-4,z+fl*3.3,'wall','flat'); continue
    H=z+fl*3.3
    if R.random()<.5 and g.area<600: hip(T,g,H+(0 if fl<2 else 1.2),slope=.22,over=.3,mat=str(R.choice(['roof','red','metal','roofdark'],p=[.35,.25,.3,.1])),n=1) if g.is_valid and len(g.exterior.coords)<14 else cap(T,g,H,'flat')
    elif d<900: flat(T,g,H,stuff=g.area>60)
    else: cap(T,g,H,'flat')
for i,(T,rgb) in enumerate(zip(KINDS,((214,212,204),(196,190,178),(176,172,166),(188,160,140),(206,206,210)))): mm=[MM[x] for x in MATS]; mm[0]=mat(f'town{i}',rgb,.85,noise=.18,scale=.08); add(T,f'town{i}',mm)
add(M,'campus'); print('buildings',round(time.time()-t0),len(M.f))
# ---------- trees, cars ----------
def tree(seed,H,Wd,leaves,size,kind='round'):
    r=np.random.default_rng(seed); T=Mesh(); n=6
    for i in range(n): a,b=2*math.pi*i/n,2*math.pi*(i+1)/n; T.poly([(.22*math.cos(a),.22*math.sin(a),-1),(.22*math.cos(b),.22*math.sin(b),-1),(.12*math.cos(b),.12*math.sin(b),H*.6),(.12*math.cos(a),.12*math.sin(a),H*.6)],'wall')
    cl=[]
    for i in range(9 if kind=='round' else 5):
        a=r.uniform(0,6.28); q=r.uniform(.1,.62); cl.append((math.cos(a)*q*Wd/2,math.sin(a)*q*Wd/2,H*r.uniform(.48,.82),Wd*r.uniform(.2,.33)))
    if kind=='tall': cl=[(r.uniform(-.3,.3),r.uniform(-.3,.3),H*(.25+.13*i),Wd*(.42-.055*i)) for i in range(6)]
    if kind=='bush': cl=[(r.uniform(-.3,.3)*Wd,r.uniform(-.3,.3)*Wd,H*.4,Wd*.32) for i in range(4)]
    p=r.standard_normal((leaves,3)); p/=np.linalg.norm(p,axis=1)[:,None]; c=np.array(cl)[r.integers(len(cl),size=leaves)]; pos=c[:,:3]+p*c[:,3:]*(r.uniform(.55,1.05,leaves)[:,None])*[1,1,.8]
    nn=p+r.normal(0,.55,(leaves,3)); nn/=np.linalg.norm(nn,axis=1)[:,None]; t=np.cross(nn,r.standard_normal((leaves,3))); t/=np.linalg.norm(t,axis=1)[:,None]; b=np.cross(nn,t); s=(size*r.uniform(.6,1.2,leaves))[:,None]
    for a_,b_,c_,d_ in zip(pos-t*s-b*s*.6,pos+t*s-b*s*.6,pos+t*s+b*s*.6,pos-t*s+b*s*.6): T.poly([a_,b_,c_,d_],'glass')
    return T
leafm=[mat('leaf1',(88,120,46),.7,var=.45,trans=.35),mat('leaf2',(68,102,42),.7,var=.4,trans=.3),mat('leaf3',(116,136,56),.7,var=.4,trans=.35),mat('flower',(196,96,120),.7,var=.5,trans=.3)]; bark=mat('bark',(96,82,66),.95)
def proto(T,lm,nm): o=add(T,nm,[bark,bark,lm]+[bark]*9); me=o.data; bpy.data.objects.remove(o); return me
TREES=[proto(tree(i,*a),leafm[l],f'tree{i}') for i,(a,l) in enumerate([((9,8,1700,.42),0),((8,7,1500,.42),1),((11,9.5,2000,.46),1),((7,6.5,1300,.4),2),((10,6.5,1500,.42),1),((8,9,1700,.42),0)])]
BUSH=[proto(tree(20+i,1.6,2.2,260,.22,'bush'),leafm[l],f'bush{i}') for i,l in enumerate((0,1,2,3))]
FARTREE=[proto(tree(30+i,9,9,240,1.1),leafm[l],f'far{i}') for i,l in enumerate((0,1,2))]
cnt=0
def plant(x,y,me,s=1,z=None):
    global cnt
    o=bpy.data.objects.new('t',me); o.location=(x,y,(gz(x,y) if z is None else z)-.1); o.rotation_euler=(0,0,rng.uniform(0,6.28)); k=s*rng.uniform(.8,1.2); o.scale=(k,k,k*rng.uniform(.9,1.15)); col.objects.link(o); cnt+=1
allb=unary_union([b[0].buffer(3.2) for b in B if seen(b[0].centroid.x,b[0].centroid.y,1.4)]+KEEP); roads=[(g,WIDE.get(c,5),c) for g,s,c,n,_ in S if c!='standard_gauge']
rd=unary_union([g.buffer(w/2+1.4) for g,w,c in roads if g.distance(cv)<2500]); play=unary_union([g.convex_hull.buffer(3) if c=='track' else g.buffer(1) for g,s,c,n,_ in U if c in('pitch','track','playground','garden','plaza') and g.length<1500]+[g.buffer(1) for g,s,c,n,_ in layer('infrastructure') if c=='parking' and g.geom_type!='Point']); wet=unary_union([g.buffer(2) if 'Poly' in g.geom_type else g.buffer(2.5) for g,s,c,n,_ in layer('water')])
ban=unary_union([allb,rd,play,wet]); shapely.prepare(ban); campus=unary_union([g for g,s,c,n,_ in U if n in CAMPUS[name]]); wood=unary_union([g.buffer(0) for g,s,c,n,_ in LAND if s=='forest']); farm=unary_union([g.buffer(0) for g,s,c,n,_ in U if c=='farmland']); lawn=unary_union([g for g,s,c,n,_ in U if c in('grass','pedestrian')]).buffer(-3)
for z_ in(campus,wood,farm,lawn): shapely.prepare(z_)
Hz={}
def hz(xs,ys): return height(xs,ys)
def scatter(n,rad,ok,meshes,s,p0=(cx,cy)):
    xy=np.c_[rng.uniform(p0[0]-rad,p0[0]+rad,n),rng.uniform(p0[1]-rad,p0[1]+rad,n)]; k=np.array([seen(x,y) for x,y in xy]); xy=xy[k]; k=~shapely.contains_xy(ban,xy)&ok(xy); xy=xy[k]; zz=hz(xy[:,0],xy[:,1])
    for (x,y),z in zip(xy,zz): plant(x,y,meshes[int(rng.integers(len(meshes)))],s,z)
from ground import noise
NZ=noise(520,14,9); clump=lambda xy:NZ[np.clip(((xy[:,1]-cy+2600)/10).astype(int),0,519),np.clip(((xy[:,0]-cx+2600)/10).astype(int),0,519)]
within=lambda g:(lambda xy:shapely.contains_xy(g,xy)); dist=lambda xy:np.hypot(xy[:,0]-cam[0],xy[:,1]-cam[1])
scatter(9000,470,lambda xy:shapely.contains_xy(campus,xy)&~shapely.contains_xy(lawn,xy)&(clump(xy)+rng.normal(0,.6,len(xy))>.45),TREES,.85)
scatter(3000,470,lambda xy:shapely.contains_xy(campus,xy),BUSH,1)
for g,w,c in roads:       # avenues
    if g.geom_type!='LineString' or g.distance(cv)>1300 or c in('path','track'): continue
    inn=campus.distance(g)<12
    for o in(-1,1):
        for a in np.arange(3,g.length,7.5 if inn else 11):
            if rng.random()>(.78 if inn else .3): continue
            p=g.interpolate(a); q=g.interpolate(min(a+1,g.length)); dx,dy=q.x-p.x,q.y-p.y; l=math.hypot(dx,dy) or 1; x,y=p.x-dy/l*o*(w/2+2.6),p.y+dx/l*o*(w/2+2.6)
            if seen(x,y) and not shapely.contains_xy(ban,x,y): plant(x,y,TREES[int(rng.integers(6))],.72)
scatter(52000,1100,lambda xy:shapely.contains_xy(wood,xy)&(dist(xy)<1300),TREES,1)
scatter(22000,1100,lambda xy:~shapely.contains_xy(wood,xy)&~shapely.contains_xy(farm,xy)&~shapely.contains_xy(campus,xy)&(clump(xy)>.35)&(dist(xy)<1300),TREES,.9)
scatter(60000,2600,lambda xy:(dist(xy)>=1250)&~shapely.contains_xy(wood,xy)&~shapely.contains_xy(farm,xy)&(clump(xy)>.2),FARTREE,1.25)
def patch(seed):
    r=np.random.default_rng(seed); T=Mesh()
    for i in range(16):
        q=tree(100*seed+i,9,9.5,110,1.5); ox,oy=r.uniform(-19,19,2); k=r.uniform(.8,1.25); n0=len(T.v); T.v+=[(x*k+ox,y*k+oy,z*k) for x,y,z in q.v]; T.f+=[tuple(v+n0 for v in f) for f in q.f]; T.m+=q.m
    return T
PATCH=[proto(patch(40+i),leafm[l],f'patch{i}') for i,l in enumerate((0,1,2,1))]
scatter(150000,5100,lambda xy:(dist(xy)>=1250)&shapely.contains_xy(wood,xy),PATCH,1)
for (x,y,me,s) in PLANTS: plant(x,y,me if not isinstance(me,tuple) else (BUSH if me[0]=='bush' else TREES)[me[1]],s)
for x,y,z,me,s in PLANTZ: plant(x,y,(BUSH if me[0]=='bush' else TREES)[me[1]],s,z)
cm=[]
for i,rgb in enumerate(((232,232,230),(40,42,46),(150,154,160),(160,44,40),(52,78,120))):
    T=Mesh(); prism(T,box(-2.2,-.9,2.2,.9),.35,1.0,'wall'); prism(T,box(-1.2,-.78,1.4,.78),1.0,1.5,'glass','wall'); o=add(T,f'car{i}',[mat(f'car{i}',rgb,.3)]+[MM[x] for x in MATS[1:]]); cm.append(o.data); bpy.data.objects.remove(o)
from ground import stripes
for g,s,c,n,_ in layer('infrastructure'):
    if c=='parking' and g.geom_type=='Polygon' and g.distance(cv)<1100:
        L_=stripes(g)
        for (a,b),(a2,b2) in zip(L_,L_[1:]):
            if math.dist(a,a2)<3 and rng.random()<.62: m=(a+b+a2+b2)/4; o=bpy.data.objects.new('c',cm[int(rng.choice(5,p=[.42,.2,.22,.07,.09]))]); o.location=(m[0],m[1],gz(*m)); o.rotation_euler=(0,0,math.atan2(b[1]-a[1],b[0]-a[0])); col.objects.link(o)
print('planted',cnt,round(time.time()-t0))
# ---------- light, camera, render ----------
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); col.objects.link(sun); saz,sel=((VIEW['sun'],29) if day else (100,60)); a,e=math.radians(saz),math.radians(sel); v=mathutils.Vector((math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),math.sin(e))); sun.rotation_euler=v.to_track_quat('Z','Y').to_euler(); sun.data.angle=math.radians(.9 if day else 40); sun.data.energy=4.4 if day else .5; sun.data.color=(1,.80,.58) if day else (.62,.76,1)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.36,.55,.95,1) if day else (.34,.46,.66,1); bg.inputs[1].default_value=.5 if day else .62
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); col.objects.link(co); sc.camera=co; co.location=cam; c.lens_unit='FOV'; c.angle=math.radians(VIEW['fov']); c.clip_end=80000; c.clip_start=5
H=int(W/1.6); pitch=math.radians(-VIEW.get('pitch',13)); d=mathutils.Vector((fwd[0]*math.cos(pitch),fwd[1]*math.cos(pitch),math.sin(pitch))); co.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SPP; sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.03; sc.cycles.use_denoising=True; sc.cycles.denoiser='OPENIMAGEDENOISE'; sc.cycles.max_bounces=5; sc.cycles.diffuse_bounces=3; sc.cycles.transmission_bounces=2; sc.cycles.sample_clamp_indirect=4
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.resolution_percentage=100; vl=sc.view_layers[0]; vl.use_pass_z=True; sc.render.use_persistent_data=False
im=sc.render.image_settings
if hasattr(im,'media_type'): im.media_type='MULTI_LAYER_IMAGE'
im.file_format='OPEN_EXR_MULTILAYER'; im.color_depth='16'; sc.render.filepath=os.path.abspath(OUT); sc.render.use_file_extension=False
from bpy_extras.object_utils import world_to_camera_view as wc
bpy.context.view_layer.update(); sp=np.c_[rng.uniform(cx-300,cx+300,4000),rng.uniform(cy-300,cy+300,4000)]; sp=sp[shapely.contains_xy(campus,sp)&~shapely.contains_xy(ban,sp)]; dg=bpy.context.evaluated_depsgraph_get(); SPOT=[]
for x,y in sp:
    p=mathutils.Vector((x,y,gz(x,y)+.8)); q=wc(sc,co,p); v=p-co.location
    if .04<q.x<.96 and .06<q.y<.9 and len(SPOT)<60 and all(abs(q.x-a_)+abs(1-q.y-b_)>.035 for a_,b_ in SPOT):
        hit,loc,*_=sc.ray_cast(dg,co.location,v.normalized(),distance=v.length-3)
        if not hit: SPOT.append([round(q.x,4),round(1-q.y,4)])
json.dump({'spots':SPOT,'cam':cam,'head':VIEW['head'],'pitch':math.degrees(pitch),'bend':BEND,'fov':VIEW['fov'],'places':{k:[[round(q.x,4),round(1-q.y,4)] for q in (wc(sc,co,mathutils.Vector(p)) for p in v)] for k,v in PLACE.items()}},open(OUT+'.json','w'))
bpy.ops.render.render(write_still=True); print('rendered',round(time.time()-t0))
